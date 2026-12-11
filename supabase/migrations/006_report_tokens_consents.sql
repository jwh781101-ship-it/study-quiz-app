-- AI시험도우미 부모 리포트 공유 토큰과 동의 기록.
--
-- 005 다음에 실행한다. 여러 번 실행해도 안전하다.
-- 두 표 모두 RLS 를 켜고 정책을 만들지 않는다: 서버(service role)만 읽고 쓴다.
--  - report_tokens: 부모 리포트 주소의 추측 불가 토큰. 원문 대신 sha256 해시만 저장한다.
--  - consents: 약관·개인정보·만 14세 미만 보호자 동의 기록.
--
-- 표가 없으면 /api/report/token 은 '준비되지 않음'을 알리고, 리포트 주소는 안내 문구만 보여 준다.

-- ============================================================
-- 1. report_tokens : 부모 리포트 읽기 전용 링크
-- ============================================================
create table if not exists public.report_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '180 days',
  revoked_at timestamptz,
  last_viewed_at timestamptz
);

create index if not exists report_tokens_user_idx on public.report_tokens (user_id, revoked_at);

alter table public.report_tokens enable row level security;
-- 정책 없음: 발급·폐기·조회는 서버(service role)만 한다.

comment on table public.report_tokens is '부모 리포트 링크. token_hash(sha256)만 저장하며, 새로 발급하면 이전 토큰을 폐기한다.';
comment on column public.report_tokens.expires_at is '링크 만료일. 기본 180일이며 학생이 새 링크를 만들면 이전 링크는 즉시 사용할 수 없다.';

-- ============================================================
-- 2. consents : 약관·개인정보·보호자 동의 기록
-- ============================================================
create table if not exists public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item text not null,
  version text not null,
  method text not null default 'signup',
  guardian_email text,
  under14 boolean not null default false,
  agreed_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'consents_item_check') then
    alter table public.consents
      add constraint consents_item_check check (item in ('terms', 'privacy', 'guardian_under14'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'consents_method_check') then
    alter table public.consents
      add constraint consents_method_check check (method in ('signup', 'purchase', 'settings'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'consents_guardian_email_check') then
    alter table public.consents
      add constraint consents_guardian_email_check
      check (guardian_email is null or guardian_email = lower(guardian_email));
  end if;
end $$;

create index if not exists consents_user_idx on public.consents (user_id, item, agreed_at desc);

alter table public.consents enable row level security;
-- 정책 없음: 동의 기록은 서버(service role)만 남기고 읽는다.

comment on table public.consents is '약관·개인정보 처리·만 14세 미만 법정대리인 동의 기록. 가입·결제 시점과 약관 버전을 함께 남긴다.';
