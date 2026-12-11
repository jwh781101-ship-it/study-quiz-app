-- AI시험도우미 유료화 1차 기반: 사용량·이용권·구매 스키마
--
-- 지금까지 대시보드에서 직접 만든 public.profiles, public.guest_usage 를 저장소에 남겨
-- 새 환경에서도 같은 구조를 재현할 수 있게 하고, 유료 이용권(entitlements)과
-- 결제 기록(purchases)을 더한다. 여러 번 실행해도 안전하다.
--
-- 적용 전에도 앱은 동작한다.
--  - 사진 사용량 칸(photo_daily_count)이 없으면 서버는 크레딧만으로 한도를 지킨다(사진 상한만 잠시 약해진다).
--  - entitlements 표가 없으면 서버는 무료 한도로 계속한다.
--
-- Supabase 대시보드 > SQL Editor 에서 이 파일 전체를 붙여넣고 Run 하거나 `supabase db push` 로 적용한다.

-- ============================================================
-- 1. profiles : 로그인 사용자의 등급·하루 사용량·복구용 이메일
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free',
  daily_count integer not null default 0,
  last_used_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 예전에 만들어진 표에도 필요한 칸을 더한다.
alter table public.profiles add column if not exists plan text not null default 'free';
alter table public.profiles add column if not exists daily_count integer not null default 0;
alter table public.profiles add column if not exists last_used_date date;
alter table public.profiles add column if not exists photo_daily_count integer not null default 0;
alter table public.profiles add column if not exists photo_last_used_date date;
alter table public.profiles add column if not exists recovery_email text;
alter table public.profiles add column if not exists recovery_email_verified_at timestamptz;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- 등급은 서버(service role)만 바꾼다. 앱 사용자가 스스로 master 가 될 수 없도록
-- profiles 에는 update 정책을 만들지 않는다.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_plan_check') then
    alter table public.profiles
      add constraint profiles_plan_check check (plan in ('free', 'premium', 'master'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_recovery_email_check') then
    alter table public.profiles
      add constraint profiles_recovery_email_check
      check (recovery_email is null or (recovery_email = lower(recovery_email) and recovery_email like '%_@_%._%'));
  end if;
end $$;

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

comment on table public.profiles is '사용자별 등급·하루 사용량·복구용 이메일. 등급 변경은 서버(service role)만 한다.';
comment on column public.profiles.photo_daily_count is '그날 사진 기반 AI 요청(출제·풀이·채점) 횟수. 무료 등급의 사진 상한을 지키는 데 쓴다.';
comment on column public.profiles.recovery_email is '아이디 계정에서 비밀번호를 잊었을 때 재설정 메일을 받을 주소(선택).';

-- ============================================================
-- 2. guest_usage : 비로그인(IP 기준) 하루 사용량
-- ============================================================
create table if not exists public.guest_usage (
  ip text primary key,
  daily_count integer not null default 0,
  last_used_date date
);

alter table public.guest_usage add column if not exists daily_count integer not null default 0;
alter table public.guest_usage add column if not exists last_used_date date;
alter table public.guest_usage add column if not exists photo_daily_count integer not null default 0;
alter table public.guest_usage add column if not exists photo_last_used_date date;

alter table public.guest_usage enable row level security;
-- 정책을 만들지 않는다: service role 서버만 읽고 쓴다.

-- ============================================================
-- 3. purchases : 결제(구매) 기록
-- ============================================================
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  -- 전자상거래법상 계약·결제 기록은 5년 보관해야 하므로 계정이 지워져도 구매 행은 남기고 user_id만 비운다.
  user_id uuid references auth.users (id) on delete set null,
  platform text not null,
  product_id text not null,
  purchase_token text,
  order_id text,
  amount integer,
  currency text not null default 'KRW',
  status text not null default 'pending',
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'purchases_platform_check') then
    alter table public.purchases
      add constraint purchases_platform_check check (platform in ('google_play', 'web', 'manual'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'purchases_status_check') then
    alter table public.purchases
      add constraint purchases_status_check check (status in ('pending', 'paid', 'refunded', 'revoked', 'failed'));
  end if;
end $$;

-- 같은 영수증(구매 토큰)이 두 번 적립되지 않게 한다.
create unique index if not exists purchases_platform_token_idx
  on public.purchases (platform, purchase_token)
  where purchase_token is not null;
create index if not exists purchases_user_idx on public.purchases (user_id, created_at desc);

alter table public.purchases enable row level security;
-- 정책 없음: 결제 검증·적립은 서버(service role)만 한다.

comment on table public.purchases is '이용권 결제 기록. 플랫폼·상품·구매 토큰·상태를 남겨 중복 적립과 환불·회수를 추적한다.';

-- ============================================================
-- 4. entitlements : 이용권(기간 + 크레딧 잔액)
-- ============================================================
create table if not exists public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  purchase_id uuid,
  product_id text not null,
  kind text not null default 'pass',
  credits_total integer not null default 0,
  credits_remaining integer not null default 0,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'entitlements_kind_check') then
    alter table public.entitlements
      add constraint entitlements_kind_check check (kind in ('pass', 'grant'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'entitlements_status_check') then
    alter table public.entitlements
      add constraint entitlements_status_check check (status in ('active', 'expired', 'revoked'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'entitlements_credits_check') then
    alter table public.entitlements
      add constraint entitlements_credits_check
      check (credits_total >= 0 and credits_remaining >= 0 and credits_remaining <= credits_total);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'entitlements_purchase_fk') then
    alter table public.entitlements
      add constraint entitlements_purchase_fk foreign key (purchase_id) references public.purchases (id) on delete set null;
  end if;
end $$;

-- 서버는 '살아 있는 이용권 중 만료가 가장 이른 것' 하나를 읽는다.
create index if not exists entitlements_active_idx
  on public.entitlements (user_id, status, expires_at);

alter table public.entitlements enable row level security;
-- 정책 없음: 사용량 판정·차감은 서버(service role)만 한다.

comment on table public.entitlements is '이용권. 기간(expires_at)과 크레딧 잔액(credits_remaining, 포인트 단위)을 함께 가진다.';
comment on column public.entitlements.credits_remaining is '남은 크레딧을 4분의 1크레딧(포인트) 단위로 저장한다. 1크레딧 = 4포인트.';

-- ============================================================
-- 5. updated_at 자동 갱신
-- ============================================================
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists purchases_touch_updated_at on public.purchases;
create trigger purchases_touch_updated_at
  before update on public.purchases
  for each row execute function public.touch_updated_at();

-- ============================================================
-- 6. 지금 쓰는 무료 한도 (참고)
-- ============================================================
-- 비로그인: 하루 5크레딧, 사진 요청 하루 1회
-- 로그인 무료: 하루 20크레딧, 사진 요청 하루 1회
-- 이용권: 이용권 잔액 + 하루 안전 상한 30크레딧·사진 10회
-- 크레딧 가중치: 텍스트 출제·풀이·전사 1, 사진 출제·풀이·채점 3, 주관식 채점 0.25
