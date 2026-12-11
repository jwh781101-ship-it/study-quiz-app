import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const page = read('src/app/page.js');
const wrong = read('src/app/WrongNote.js');
const stats = read('src/app/StudyStats.js');
const mateRoom = read('src/app/MateRoom.js');
const client = read('src/app/lib/study-sync-client.js');
const privacy = read('src/app/privacy/page.js');
const terms = read('src/app/terms/page.js');
const sql = read('supabase/migrations/001_user_study_data.sql');

test('설정 화면에 회원탈퇴 버튼과 확인 절차가 있다', () => {
  assert.match(page, /회원탈퇴\(계정 및 기록 삭제\)/);
  assert.match(page, /aria-label="회원탈퇴 확인"/);
  assert.match(page, /정말 탈퇴하시겠어요\?/);
  assert.match(page, /탈퇴하고 모두 삭제/);
  assert.match(page, /setDeleteStep\(1\)/);
});

test('회원탈퇴는 본인 토큰으로 DELETE /api/account 를 호출하고 기기 기록을 지운다', () => {
  assert.match(page, /fetch\('\/api\/account',\{method:'DELETE',headers:\{Authorization:'Bearer '\+token\}\}\)/);
  assert.match(page, /clearLocalStudyData\(\)/);
  assert.match(page, /setStorageWarning\('회원탈퇴가 완료되었습니다/);
});

test('로그인하면 학습 기록을 받아 병합하고 이후 변경을 서버에 올린다', () => {
  assert.match(page, /syncStudyData\(\)/);
  assert.match(page, /normalizeMate\(d\.mate_state\)/);
  assert.match(page, /if\(gain\.earned>0&&saveMate\(gain\.state\)\)setReward\(gain\);queueStudyPush\(\)/);
  assert.match(page, /queueStudyPush\(\)\}/);
});

test('오답 삭제·통계 초기화·목표일 저장이 동기화를 유발한다', () => {
  assert.match(wrong, /queueStudyPush\(\)/);
  assert.match(stats, /queueStudyPush\(\)/);
  assert.match(page, /setStorageWarning\('목표일을 저장했어요\.'\);queueStudyPush\(\)/);
  assert.match(page, /safeTextWrite\('ddayLabel',''\);queueStudyPush\(\)/);
});

test('메이트 꾸미기 저장도 동기화를 유발한다', () => {
  assert.match(page, /mateRef\.current=safe;setMate\(safe\);queueStudyPush\(\)/);
  assert.doesNotMatch(mateRoom, /이 기기에 저장돼요/);
});

test('동기화 클라이언트는 비회원이면 아무것도 올리지 않는다', () => {
  assert.match(client, /if \(!token\) return remember\(\{ state: 'guest'/);
  assert.match(client, /mergeStudyData\(local, serverRev \? body\.data : null\)/);
  assert.match(client, /available === false/);
});

test('개인정보처리방침은 정식 고지 항목을 모두 담는다', () => {
  assert.match(privacy, /개인정보처리방침/);
  assert.match(privacy, /jwh781101@gmail\.com/);
  assert.match(privacy, /회원탈퇴/);
  assert.match(privacy, /계정 식별자/);
  assert.match(privacy, /IP 주소/);
  assert.match(privacy, /Supabase/);
  assert.match(privacy, /Anthropic/);
  assert.match(privacy, /Google LLC/);
  assert.match(privacy, /Vercel/);
  assert.match(privacy, /국외/);
  assert.match(privacy, /사업자등록번호/);
  assert.match(privacy, /통신판매업/);
  assert.match(privacy, /나의 학습 설정 → 회원탈퇴/);
  assert.doesNotMatch(privacy, /정식 출시용 법적 고지를 대신하지 않습니다/);
  assert.doesNotMatch(privacy, /운영자가 확정해야 합니다/);
});

test('이용약관 페이지는 AI 한계·금지 행위·환불·준거법을 담는다', () => {
  assert.match(terms, /서비스 이용약관/);
  assert.match(terms, /AI 결과의 한계/);
  assert.match(terms, /금지 행위/);
  assert.match(terms, /청약철회/);
  assert.match(terms, /환불/);
  assert.match(terms, /사용 횟수/);
  assert.match(terms, /준거법/);
  assert.match(terms, /jwh781101@gmail\.com/);
  assert.match(terms, /href="\/privacy"/);
});

test('홈과 설정의 개인정보처리방침 링크 옆에 이용약관·회사 소개·계정 삭제 링크가 있다', () => {
  assert.match(page, /<p className="muted"><a href="\/privacy">개인정보처리방침<\/a> · <a href="\/terms">이용약관<\/a> · <a href="\/account\/delete">계정 삭제<\/a> · <a href="\/company">회사 소개<\/a><\/p>/);
});

test('마이그레이션은 테이블·RLS·본인 정책·연쇄 삭제를 정의한다', () => {
  assert.match(sql, /create table if not exists public\.user_study_data/);
  assert.match(sql, /user_id uuid primary key references auth\.users \(id\) on delete cascade/);
  for (const column of ['wrong_notes jsonb not null default', 'study_stats jsonb not null default', 'mate_state jsonb not null default', 'dday jsonb not null default', 'updated_at timestamptz not null default now()']) {
    assert.ok(sql.includes(column), column);
  }
  assert.match(sql, /enable row level security/);
  assert.match(sql, /auth\.uid\(\) = user_id/);
  assert.match(sql, /for select using/);
  assert.match(sql, /for insert with check/);
  assert.match(sql, /for update using/);
  assert.match(sql, /for delete using/);
});
