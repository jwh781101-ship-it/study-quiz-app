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
