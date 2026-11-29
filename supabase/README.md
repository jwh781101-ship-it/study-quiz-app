# Supabase 마이그레이션

AI시험도우미는 Supabase 테이블 두 개를 사용합니다.

| 파일 | 만드는 것 | 없을 때 앱 동작 |
| --- | --- | --- |
| `migrations/001_user_study_data.sql` | 학습 기록 동기화 테이블(`public.user_study_data`)과 본인만 접근하는 RLS 정책 | 기기(localStorage)에만 저장 |
| `migrations/002_ai_jobs.sql` | 백그라운드 작업 테이블(`public.ai_jobs`), RLS, 정리용 인덱스·함수 | 출제·풀이·사진 채점을 기다렸다가 바로 표시(동기 처리) |

두 파일 모두 **여러 번 실행해도 안전**합니다.

## 한 번에 적용하기 (권장)

1. Supabase 대시보드(https://supabase.com/dashboard)에서 AI시험도우미 프로젝트를 엽니다.
2. 왼쪽 메뉴의 **SQL Editor**를 엽니다.
3. 저장소의 **`supabase/ALL_SETUP.sql`** 내용 전체를 붙여넣고 **Run** 을 누릅니다.
4. "Success. No rows returned"가 나오면 적용된 것입니다.

`ALL_SETUP.sql`은 001과 002를 순서대로 합친 파일이라 이것 하나만 실행하면 됩니다.
따로 적용하려면 `migrations/001_user_study_data.sql`, `migrations/002_ai_jobs.sql`을 차례로 실행하세요.

또는 Supabase CLI를 쓰는 경우:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

## 적용 전후 동작

- 적용 전: `/api/study-data`는 `available:false`를, `/api/generate`는 백그라운드 작업 없이 기존처럼 결과를 돌려줍니다. 오류로 멈추지 않습니다.
- 적용 후: 로그인 사용자의 오답노트·학습 통계·메이트 상태·목표일이 계정에 동기화되고, 회원탈퇴 시 함께 삭제됩니다.
- `ai_jobs` 적용 후: 출제·풀이·사진 채점 요청이 `202`와 `jobId`/`jobToken`으로 접수되고 서버에서 계속 처리됩니다. 화면을 떠나거나 새로고침해도 돌아오면 결과가 복원됩니다.

## 참고

- `ai_jobs`에는 토큰 원문 대신 sha256 해시만 저장하고, RLS 정책 없이 `service_role` 서버 키로만 접근합니다.
- 오래된 작업 정리가 필요하면 SQL Editor에서 `select public.cleanup_ai_jobs();`를 실행하세요. (완료·실패 2일, 방치된 진행 중 작업 1일 기준)
