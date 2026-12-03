-- AI시험도우미 Supabase 1회 설정 파일 (전체)
--
-- Supabase 대시보드(https://supabase.com/dashboard)에서 AI시험도우미 프로젝트를 열고
-- 왼쪽 메뉴의 SQL Editor 에 이 파일 내용 전체를 붙여넣은 뒤 Run 을 누르면 한 번에 적용됩니다.
-- 001(학습 기록 동기화) + 002(백그라운드 작업) 마이그레이션을 합친 파일이며, 여러 번 실행해도 안전합니다.
--
-- 적용 전에도 앱은 정상 동작합니다(백그라운드 작업 대신 기존처럼 기다렸다가 바로 결과 표시).
-- 적용 후에는 화면을 떠나도 출제·풀이·사진 채점이 서버에서 계속되고 돌아오면 결과가 복원됩니다.

-- ============================================================
-- 001_user_study_data.sql
-- ============================================================
-- AI시험도우미 학습 기록 동기화 테이블
-- Supabase 대시보드 > SQL Editor 에서 이 파일을 그대로 실행하거나 `supabase db push`로 1회 적용합니다.
-- 적용 후에는 로그인한 사용자의 오답노트·학습 통계·메이트 상태·목표일이 기기 간에 동기화됩니다.

create table if not exists public.user_study_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  wrong_notes jsonb not null default '[]'::jsonb,
  study_stats jsonb not null default '{}'::jsonb,
  mate_state jsonb not null default '{}'::jsonb,
  dday jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.user_study_data is '사용자별 학습 기록(오답노트·통계·메이트·목표일) 저장소';
comment on column public.user_study_data.user_id is 'auth.users(id)와 1:1로 연결되며 계정 삭제 시 함께 삭제된다.';

-- 행 수준 보안: 로그인한 본인 행만 읽고 쓸 수 있다.
alter table public.user_study_data enable row level security;

drop policy if exists "user_study_data_select_own" on public.user_study_data;
create policy "user_study_data_select_own" on public.user_study_data
  for select using (auth.uid() = user_id);

drop policy if exists "user_study_data_insert_own" on public.user_study_data;
create policy "user_study_data_insert_own" on public.user_study_data
  for insert with check (auth.uid() = user_id);

drop policy if exists "user_study_data_update_own" on public.user_study_data;
create policy "user_study_data_update_own" on public.user_study_data
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "user_study_data_delete_own" on public.user_study_data;
create policy "user_study_data_delete_own" on public.user_study_data
  for delete using (auth.uid() = user_id);

-- updated_at 은 클라이언트 값을 신뢰하지 않고 DB에서 갱신한다.
create or replace function public.touch_user_study_data_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_study_data_touch_updated_at on public.user_study_data;
create trigger user_study_data_touch_updated_at
  before update on public.user_study_data
  for each row execute function public.touch_user_study_data_updated_at();

grant select, insert, update, delete on public.user_study_data to authenticated;

-- ============================================================
-- 002_ai_jobs.sql
-- ============================================================
-- AI시험도우미 백그라운드 Job 저장소
-- 사용자가 다른 앱을 보거나 화면을 떠나도 진행 중인 출제·풀이·사진 채점이 계속되고,
-- 돌아왔을 때 결과를 복원할 수 있도록 작업 상태를 서버에 남깁니다.
-- Supabase 대시보드 > SQL Editor 에서 이 파일을 그대로 실행하거나 `supabase db push`로 1회 적용합니다.

create table if not exists public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  -- 클라이언트가 받은 jobToken의 sha256. 원문 토큰은 DB에 저장하지 않는다.
  token_hash text not null,
  kind text not null,
  status text not null check (status in ('pending', 'done', 'error')),
  result jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.ai_jobs is '백그라운드 AI 작업(출제·풀이·사진 채점) 상태 저장소. 서버의 service_role 키로만 접근한다.';
comment on column public.ai_jobs.token_hash is 'jobToken의 sha256 16진 문자열. 토큰 원문은 저장하지 않는다.';
comment on column public.ai_jobs.kind is '작업 종류: quiz(출제), solve(풀이), photo_grade(사진 채점)';
comment on column public.ai_jobs.status is 'pending(진행 중) · done(완료) · error(실패)';

-- 오래된 완료 작업 정리와 생성 시각 기준 조회를 빠르게 한다.
create index if not exists ai_jobs_created_at_idx on public.ai_jobs (created_at);
create index if not exists ai_jobs_status_created_at_idx on public.ai_jobs (status, created_at);

-- 행 수준 보안: 정책을 만들지 않고 클라이언트 권한도 회수해 브라우저에서 직접 읽고 쓸 수 없게 한다.
-- 서버는 SUPABASE_SERVICE_ROLE_KEY로 접근하며 service_role은 RLS를 우회한다.
alter table public.ai_jobs enable row level security;
revoke all on public.ai_jobs from anon, authenticated;
grant all on public.ai_jobs to service_role;

-- updated_at 은 애플리케이션 값을 신뢰하지 않고 DB에서 갱신한다.
create or replace function public.touch_ai_jobs_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists ai_jobs_touch_updated_at on public.ai_jobs;
create trigger ai_jobs_touch_updated_at
  before update on public.ai_jobs
  for each row execute function public.touch_ai_jobs_updated_at();

-- 정리용: 이틀 넘게 남아 있는 완료/실패 작업과 하루 넘게 방치된 pending 작업을 지운다.
-- 서버가 주기적으로 호출하지 않으므로 필요할 때 SQL Editor에서 실행하면 된다.
create or replace function public.cleanup_ai_jobs()
returns void
language sql
as $$
  delete from public.ai_jobs
   where (status in ('done', 'error') and created_at < now() - interval '2 days')
      or (status = 'pending' and created_at < now() - interval '1 day');
$$;

comment on function public.cleanup_ai_jobs() is '오래된 ai_jobs 행을 정리한다. 필요할 때 select public.cleanup_ai_jobs(); 로 실행.';

-- ============================================================
-- 003_user_study_extras.sql
-- ============================================================
-- 암기 카드·영어 단어장·기기 설정(선택한 캐릭터, 메이트 표시)을 계정에 동기화하기 위한 열.
-- 여러 번 실행해도 안전합니다. 적용 전에도 앱은 동작하지만 이 항목들은 서버에 저장되지 않습니다.
alter table public.user_study_data add column if not exists extras jsonb not null default '{}'::jsonb;
comment on column public.user_study_data.extras is '암기 카드 덱(flash_decks), 영어 단어장(bookmarks), 기기 설정(prefs)';

-- ============================================================
-- 004_master_emails.sql
-- ============================================================
-- 운영자·가족 계정을 무제한(마스터)으로 지정하는 이메일 목록.
-- 서버(service role)만 읽는다: RLS 를 켜고 정책을 만들지 않았으므로 앱 사용자는 접근할 수 없다.
-- 목록의 이메일로 확인된(구글 등) 계정은 가입 여부와 상관없이 AI 사용 한도가 없다.
create table if not exists public.master_emails (
  email text primary key check (email = lower(email)),
  note text,
  created_at timestamptz not null default now()
);
alter table public.master_emails enable row level security;
-- 예: insert into public.master_emails (email, note) values ('someone@gmail.com', '설명') on conflict (email) do nothing;