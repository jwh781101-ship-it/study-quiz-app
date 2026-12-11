# Supabase 마이그레이션

AI시험도우미가 쓰는 Supabase 표와, 표가 없을 때 앱이 어떻게 동작하는지 정리한다.
모든 파일은 **여러 번 실행해도 안전**하다(`create table if not exists`, `add column if not exists`).

| 파일 | 만드는 것 | 없을 때 앱 동작 |
| --- | --- | --- |
| `migrations/001_user_study_data.sql` | 학습 기록 동기화 표(`public.user_study_data`)과 본인만 접근하는 RLS 정책 | 기기(localStorage)에만 저장 |
| `migrations/002_ai_jobs.sql` | 백그라운드 작업 표(`public.ai_jobs`), RLS, 정리용 인덱스·함수 | 출제·풀이·사진 채점을 기다렸다가 바로 표시(동기 처리) |
| `migrations/003_user_study_extras.sql` | 학습 기록 확장(카드·단어장·설정) 열 | 확장 기록은 기기에만 저장 |
| `migrations/004_master_emails.sql` | 운영자·가족 무제한 계정 목록 | 이메일 기준 마스터 판정 없음 |
| `migrations/005_profiles_usage_entitlements.sql` | `profiles`(등급·하루 사용량·복구용 이메일), `guest_usage`(비회원 IP 사용량), `purchases`(결제 기록), `entitlements`(이용권 기간·크레딧) | 크레딧 한도만으로 동작. 사진 하루 상한은 표 열이 생기기 전까지 크레딧으로만 지켜짐. 이용권 표가 없으면 무료 한도로 계속 |
| `migrations/006_report_tokens_consents.sql` | `report_tokens`(부모 리포트 링크 해시), `consents`(약관·개인정보·보호자 동의 기록) | `/api/report/token` 은 "준비되지 않음"을 알리고, 보호자 동의는 가입 메타데이터에만 남음 |

## 한 번에 적용하기 (권장)

1. Supabase 대시보드(https://supabase.com/dashboard)에서 AI시험도우미 프로젝트를 엽니다.
2. 왼쪽 메뉴의 **SQL Editor**를 엽니다.
3. `migrations/005_profiles_usage_entitlements.sql` → `migrations/006_report_tokens_consents.sql` 순서로 내용 전체를 붙여넣고 **Run** 을 누릅니다.
4. "Success. No rows returned"가 나오면 적용된 것입니다.

`supabase/ALL_SETUP.sql`은 001·002(그리고 이후 003·004까지 합친 것)를 한 번에 적용하는 파일입니다.
유료화 1차 기반(005·006)은 위 순서로 따로 실행하세요.

또는 Supabase CLI를 쓰는 경우:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

## 적용 전후 동작

- **005 전**: 서버는 `select('*')`로 읽고, 사진 사용량 열이 없으면 사진 칸 기록을 건너뛰고 크레딧만 차감한다(오류로 멈추지 않음). `entitlements`가 없으면 무료 한도로 계속한다.
- **005 후**: 비회원·로그인 무료 사용자의 사진 요청 하루 1회 상한이 정확히 기록되고, 이용권(기간·크레딧 잔액)을 서버가 판정·차감한다.
- **006 전**: 부모 리포트 링크를 만들 수 없고(안내 문구 표시), 동의 기록은 가입 사용자 메타데이터에만 남는다.
- **006 후**: 부모 리포트 링크 발급·폐기와 약관·보호자 동의 기록이 동작한다.

## 크레딧 기준 (서버 `src/app/lib/ai-server.js`)

| 등급 | 하루/잔액 | 사진 요청 |
| --- | --- | --- |
| 비로그인 | 하루 5크레딧 | 하루 1회 |
| 로그인 무료 | 하루 5크레딧 | 하루 1회 |
| 이용권 | 상품별 크레딧(40·80·240) + 하루 안전 상한 20크레딧 | 하루 5회 |
| master | 무제한 | 무제한 |

요청 가중치: 문제 만들기·풀이·글 읽기·문제 번호 인식 1크레딧, 사진 출제·사진 풀이·사진 채점 3크레딧, 주관식 답 채점 0.25크레딧.

## 참고

- `ai_jobs`, `profiles`, `guest_usage`, `purchases`, `entitlements`, `report_tokens`, `consents`는 RLS를 켜고 정책을 만들지 않아 `service_role` 서버 키로만 읽고 쓴다.
- `profiles`에는 select(본인) 정책만 둔다. 등급(`plan`)은 서버만 바꿀 수 있어 앱에서 master로 올릴 수 없다.
- `report_tokens`에는 링크 원문 대신 sha256 해시만 저장한다. 새로 발급하면 이전 링크는 `revoked_at`으로 폐기된다.
- `purchases`는 전자상거래법상 5년 보관을 위해 계정이 지워져도 행을 남기고 `user_id`만 비운다(`on delete set null`).
