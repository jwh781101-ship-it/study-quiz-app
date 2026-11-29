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
