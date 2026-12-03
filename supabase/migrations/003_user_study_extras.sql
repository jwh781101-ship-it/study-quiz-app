-- 암기 카드·영어 단어장·기기 설정(선택한 캐릭터, 메이트 표시)을 계정에 동기화하기 위한 열.
-- 여러 번 실행해도 안전합니다. 적용 전에도 앱은 동작하지만 이 항목들은 서버에 저장되지 않습니다.
alter table public.user_study_data add column if not exists extras jsonb not null default '{}'::jsonb;
comment on column public.user_study_data.extras is '암기 카드 덱(flash_decks), 영어 단어장(bookmarks), 기기 설정(prefs)';