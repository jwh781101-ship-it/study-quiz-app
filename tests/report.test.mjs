import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');

const daily = await import(new URL('src/app/lib/study-daily.js', root));
const reportLib = await import(new URL('src/app/lib/report.js', root));
const tokenLib = await import(new URL('src/app/lib/report-token.js', root));

test('하루 학습량은 같은 날 여러 세트를 합산하고 날짜별 최대값으로 병합한다', () => {
  let dailyStats = daily.addDailyEntry([], { date: '2026-12-10', quiz: 1, questions: 10, correct: 6 });
  dailyStats = daily.addDailyEntry(dailyStats, { date: '2026-12-10', quiz: 1, questions: 5, correct: 4 });
  dailyStats = daily.addDailyEntry(dailyStats, { date: '2026-12-11', quiz: 1, questions: 3, correct: 3 });
  assert.deepEqual(dailyStats, [
    { date: '2026-12-11', quiz: 1, questions: 3, correct: 3 },
    { date: '2026-12-10', quiz: 2, questions: 15, correct: 10 },
  ]);
  const merged = daily.mergeDaily(dailyStats, [{ date: '2026-12-10', quiz: 2, questions: 15, correct: 10 }]);
  assert.deepEqual(merged, dailyStats, '같은 기록을 다시 병합해도 수치가 늘지 않는다');
});

test('단원별 정답률은 과목·단원을 합산하고 잘못된 값은 버린다', () => {
  let units = daily.addUnitEntry([], { subject: '수학', unit: '일차방정식', questions: 10, correct: 6 });
  units = daily.addUnitEntry(units, { subject: '수학', unit: '일차방정식', questions: 10, correct: 9 });
  units = daily.addUnitEntry(units, { subject: '과학', unit: '', questions: 4, correct: 2 });
  assert.deepEqual(units, [
    { subject: '수학', unit: '일차방정식', total: 20, correct: 15 },
    { subject: '과학', unit: '', total: 4, correct: 2 },
  ]);
  assert.equal(daily.normalizeUnitStats(units).filter(item => item.unit === '일차방정식')[0].correct, 15);
  assert.deepEqual(daily.normalizeUnitStats([{ subject: '', unit: '', total: 3 }]), []);
  assert.deepEqual(daily.normalizeUnitStats('x'), []);
});

test('기록은 최대 60일·60단원까지만 남긴다', () => {
  const days = Array.from({ length: 80 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), quiz: 1, questions: 3, correct: 2 }));
  assert.equal(daily.normalizeDaily(days).length, daily.MAX_DAILY_DAYS);
  const units = Array.from({ length: 80 }, (_, i) => ({ subject: '수학', unit: '단원' + i, total: 10 + i, correct: 5 }));
  assert.equal(daily.normalizeUnitStats(units).length, daily.MAX_UNITS);
});

test('주간 리포트는 최근 7일과 전주를 비교하고 약한 단원·오답 과목을 고른다', () => {
  const stats = {
    daily: [
      { date: '2026-12-11', quiz: 1, questions: 10, correct: 8 },
      { date: '2026-12-09', quiz: 1, questions: 5, correct: 2 },
      { date: '2026-12-01', quiz: 1, questions: 8, correct: 4 },
      { date: '2026-11-30', quiz: 1, questions: 6, correct: 3 },
      { date: '2026-10-01', quiz: 1, questions: 9, correct: 9 },
    ],
    unitStats: [
      { subject: '수학', unit: '일차방정식', total: 10, correct: 3 },
      { subject: '과학', unit: '전기와 자기', total: 8, correct: 6 },
      { subject: '국어', unit: '문학', total: 2, correct: 0 },
    ],
  };
  const report = reportLib.weeklyReport(stats, [{ subject: '수학' }, { subject: '수학' }, { subject: '과학' }], { today: '2026-12-11' });
  assert.equal(report.range.start, '2026-12-05');
  assert.equal(report.range.end, '2026-12-11');
  assert.equal(report.range.previousStart, '2026-11-28');
  assert.equal(report.range.previousEnd, '2026-12-04');
  assert.equal(report.current.questions, 15);
  assert.equal(report.current.correct, 10);
  assert.equal(report.current.accuracy, 67);
  assert.equal(report.current.days, 2);
  assert.equal(report.previous.questions, 14);
  assert.equal(report.delta.questions, 1);
  assert.deepEqual(report.weakUnits.map(item => item.unit), ['일차방정식', '전기와 자기']);
  assert.deepEqual(report.topWrongSubjects, [{ subject: '수학', count: 2 }, { subject: '과학', count: 1 }]);
  assert.equal(report.hasData, true);
  assert.equal(reportLib.weeklyReport(null, null, { today: '2026-12-11' }).hasData, false);
});

test('리포트 링크 상태는 폐기·만료를 구분한다', () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  const past = new Date(Date.now() - 86400000).toISOString();
  assert.equal(reportLib.reportLinkStatus(null), 'notfound');
  assert.equal(reportLib.reportLinkStatus({ expires_at: future, revoked_at: null }), 'active');
  assert.equal(reportLib.reportLinkStatus({ expires_at: future, revoked_at: past }), 'revoked');
  assert.equal(reportLib.reportLinkStatus({ expires_at: past, revoked_at: null }), 'expired');
  assert.equal(reportLib.reportLinkStatus({ expires_at: 'nope' }), 'expired');
});

test('리포트 토큰은 추측 불가능한 값이고 저장용 해시만 남긴다', () => {
  const token = tokenLib.newReportToken();
  assert.match(token, /^[A-Za-z0-9_-]{24,80}$/);
  assert.notEqual(token, tokenLib.newReportToken());
  assert.equal(tokenLib.validReportToken(token), true);
  assert.equal(tokenLib.validReportToken('short'), false);
  assert.equal(tokenLib.validReportToken(token + '!'), false);
  assert.equal(tokenLib.validReportToken(null), false);
  const hash = tokenLib.hashReportToken(token);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(tokenLib.hashReportToken(token), hash);
  assert.ok(!hash.includes(token));
});

test('리포트 API 는 발급·재발급·폐기를 지원하고 토큰 원문을 저장하지 않는다', () => {
  const route = read('src/app/api/report/token/route.js');
  assert.match(route, /export async function GET/);
  assert.match(route, /export async function POST/);
  assert.match(route, /export async function DELETE/);
  assert.match(route, /requireUser\(request\)/);
  assert.match(route, /token_hash: hashReportToken\(token\)/);
  assert.doesNotMatch(route, /token_hash: token/);
  assert.match(route, /revoked_at: now\.toISOString\(\)/);
  assert.match(route, /'\/report\/' \+ token/);
});

test('리포트 페이지는 토큰으로만 열리고 검색에 노출되지 않는다', () => {
  const page = read('src/app/report/[token]/page.js');
  assert.match(page, /export const dynamic = 'force-dynamic'/);
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /eq\('token_hash', hash\)/);
  assert.match(page, /reportLinkStatus\(row\)/);
  assert.match(page, /last_viewed_at/);
  assert.doesNotMatch(page, /user\.email|accountLabel|student@/);
  assert.match(page, /readOnly|읽기 전용/);
});

test('학생 화면의 오늘의 학습 카드 공유는 공유 시트와 복사로 동작한다', () => {
  const stats = read('src/app/StudyStats.js');
  assert.match(stats, /navigator\.share/);
  assert.match(stats, /clipboard\.writeText/);
  assert.match(stats, /오늘의 학습 카드 공유/);
  assert.match(stats, /koreaDay\(\)/);
  assert.match(stats, /더 볼 단원/);
  const page = read('src/app/page.js');
  assert.match(page, /addDailyEntry\(stats\.daily/);
  assert.match(page, /addUnitEntry\(stats\.unitStats/);
  assert.match(page, /<ReportShare onMessage=\{setStorageWarning\}\/>/);
});
