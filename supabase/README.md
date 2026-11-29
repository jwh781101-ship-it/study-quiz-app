# Supabase 마이그레이션

`migrations/001_user_study_data.sql`은 학습 기록 동기화 테이블(`public.user_study_data`)과
본인만 접근할 수 있는 RLS 정책을 만듭니다. **한 번만 실행하면 됩니다.**

## 적용 방법

1. Supabase 대시보드(https://supabase.com/dashboard)에서 AI시험도우미 프로젝트를 엽니다.
2. 왼쪽 메뉴의 **SQL Editor**를 열고 `migrations/001_user_study_data.sql` 내용을 그대로 붙여넣은 뒤 **Run**을 누릅니다.
3. "Success. No rows returned"가 나오면 적용된 것입니다.

또는 Supabase CLI를 쓰는 경우:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

## 적용 전후 동작

- 적용 전: `/api/study-data`가 `available:false`를 돌려주고 앱은 기기 저장소(localStorage)만 사용합니다. 오류로 멈추지 않습니다.
- 적용 후: 로그인한 사용자의 오답노트·학습 통계·메이트 상태·목표일이 계정에 동기화되고, 회원탈퇴 시 함께 삭제됩니다.
