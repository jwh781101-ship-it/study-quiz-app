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