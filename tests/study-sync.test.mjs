import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const mateURL = 'data:text/javascript;base64,' + Buffer.from(fs.readFileSync(new URL('src/app/lib/mate.js', root), 'utf8')).toString('base64');
const toDataURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
const syncReviewURL = toDataURL(fs.readFileSync(new URL('src/app/lib/review.js', root), 'utf8'));
const dailyURL = toDataURL(fs.readFileSync(new URL('src/app/lib/study-daily.js', root), 'utf8'));
const syncFlashURL = toDataURL(fs.readFileSync(new URL('src/app/lib/flashcards.js', root), 'utf8').replace("'./review'", JSON.stringify(syncReviewURL)));
const syncCode = fs.readFileSync(new URL('src/app/lib/study-sync.js', root), 'utf8').replace("'./mate'", JSON.stringify(mateURL)).replace("'./flashcards'", JSON.stringify(syncFlashURL)).replace("'./review'", JSON.stringify(syncReviewURL)).replace("'./study-daily'", JSON.stringify(dailyURL));
const sync = await import('data:text/javascript;base64,' + Buffer.from(syncCode).toString('base64'));

const note = (id, extra = {}) => ({ id, date: '2026. 11. 29.', subject: '과학', grade: '중2', question: '문제 ' + id, options: ['① 하나', '② 둘'], answer: '① 하나', myAnswer: '② 둘', explanation: '해설', ...extra });

test('오답노트는 id 기준으로 중복을 제거한다', () => {
  const merged = sync.mergeWrongNotes([note(5)], [note(5, { question: '다른 문제' })]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].question, '문제 5');
});

test('오답노트는 id가 달라도 문제와 정답이 같으면 하나로 합친다', () => {
  const merged = sync.mergeWrongNotes([note(1)], [note(2, { id: 2, question: '문제 1' })]);
  assert.equal(merged.length, 1);
});

test('오답노트 병합은 최신순으로 정렬하고 100개까지만 남긴다', () => {
  const local = Array.from({ length: 60 }, (_, i) => note(i + 1));
  const remote = Array.from({ length: 60 }, (_, i) => note(i + 101));
  const merged = sync.mergeWrongNotes(local, remote);
  assert.equal(merged.length, sync.MAX_WRONG_NOTES);
  assert.equal(merged[0].id, 160);
  assert.equal(merged.at(-1).id, 21);
  assert.deepEqual(sync.mergeWrongNotes(local, local), sync.mergeWrongNotes(local, []));
});

test('오답노트 정규화는 문제가 없는 항목과 긴 문자열을 정리한다', () => {
  assert.equal(sync.normalizeWrongNote({ question: '   ' }), null);
  assert.equal(sync.normalizeWrongNote('문자열'), null);
  const normalized = sync.normalizeWrongNote({ id: 'abc', question: '질문', options: ['보기', '', 3], answer: 'x'.repeat(9000) });
  assert.deepEqual(normalized.options, ['보기']);
  assert.equal(normalized.answer.length, 4000);
});

test('학습 통계는 항목별 최대값으로 합치고 정답 수가 문제 수를 넘지 않는다', () => {
  const local = { totalQuiz: 3, totalCorrect: 7, totalQuestions: 5, subjectStats: { 과학: { total: 5, correct: 4 } }, recentDates: ['2026. 11. 29.'] };
  const remote = { totalQuiz: 8, totalCorrect: 9, totalQuestions: 12, subjectStats: { 과학: { total: 3, correct: 3 }, 수학: { total: 4, correct: 2 } }, recentDates: ['2026. 11. 28.'] };
  const merged = sync.mergeStudyStats(local, remote);
  assert.equal(merged.totalQuiz, 8);
  assert.equal(merged.totalQuestions, 12);
  assert.ok(merged.totalCorrect <= merged.totalQuestions);
  assert.deepEqual(merged.subjectStats, { 과학: { total: 5, correct: 4 }, 수학: { total: 4, correct: 2 } });
  assert.deepEqual(merged.recentDates, ['2026. 11. 29.', '2026. 11. 28.']);
});

test('학습 통계 병합은 반복해도 값이 늘지 않는다', () => {
  const local = { totalQuiz: 3, totalCorrect: 4, totalQuestions: 5, subjectStats: { 과학: { total: 5, correct: 4 } }, recentDates: ['2026. 11. 29.'] };
  const remote = { totalQuiz: 8, totalCorrect: 9, totalQuestions: 12, subjectStats: { 수학: { total: 4, correct: 2 } }, recentDates: [] };
  const once = sync.mergeStudyStats(local, remote);
  assert.deepEqual(sync.mergeStudyStats(once, remote), once);
  assert.deepEqual(sync.mergeStudyStats(once, once), once);
});

test('잘못된 통계 값은 0으로 보정한다', () => {
  const stats = sync.normalizeStudyStats({ totalQuiz: -3, totalCorrect: 'x', totalQuestions: 2.9, subjectStats: { 과학: { total: 1, correct: 5 } }, recentDates: ['a', 'a', 3] });
  assert.deepEqual(stats, { totalQuiz: 0, totalCorrect: 0, totalQuestions: 2, subjectStats: { 과학: { total: 1, correct: 1 } }, recentDates: ['a'], daily: [], unitStats: [] });
});

test('메이트는 XP 최대값과 학습일·보상 세션 합집합으로 합친다', () => {
  const local = { xp: 200, totalSessions: 4, totalQuestions: 40, lastStudyDate: '2026-11-28', studyDays: ['2026-11-27', '2026-11-28'], rewardedSessions: ['a', 'b'], equipped: { background: 'night', accessory: 'glasses' } };
  const remote = { xp: 90, totalSessions: 6, totalQuestions: 50, lastStudyDate: '2026-11-29', studyDays: ['2026-11-29'], rewardedSessions: ['b', 'c'], equipped: { background: 'mint', accessory: 'cap' } };
  const merged = sync.mergeMateState(local, remote);
  assert.equal(merged.xp, 200);
  assert.equal(merged.totalSessions, 6);
  assert.equal(merged.totalQuestions, 50);
  assert.equal(merged.lastStudyDate, '2026-11-29');
  assert.deepEqual(merged.studyDays, ['2026-11-27', '2026-11-28', '2026-11-29']);
  assert.deepEqual(merged.rewardedSessions, ['a', 'b', 'c']);
  assert.deepEqual(merged.equipped, { background: 'night', accessory: 'glasses' });
  assert.deepEqual(sync.mergeMateState(merged, remote), merged);
});

test('메이트 기록이 없으면 기본 상태를 만든다', () => {
  const merged = sync.mergeMateState(null, undefined);
  assert.equal(merged.xp, 0);
  assert.deepEqual(merged.equipped, { background: 'sky', accessory: 'none' });
});

test('목표일은 이 기기 값이 있으면 유지하고, 없으면 서버 값을 쓴다', () => {
  assert.deepEqual(sync.mergeDday({ date: '2026-12-10', label: '기말고사' }, { date: '2026-12-01', label: '중간고사' }), { date: '2026-12-10', label: '기말고사' });
  assert.deepEqual(sync.mergeDday({ date: '', label: '지워짐' }, { date: '2026-12-01', label: '중간고사' }), { date: '2026-12-01', label: '중간고사' });
  assert.deepEqual(sync.normalizeDday({ date: '2026-13-99', label: 'x' }), { date: '', label: '' });
});

test('전체 병합은 네 영역을 모두 돌려주고 반복 실행에 안전하다', () => {
  const local = { wrong_notes: [note(1)], study_stats: { totalQuiz: 1, totalCorrect: 1, totalQuestions: 2, subjectStats: { 과학: { total: 2, correct: 1 } }, recentDates: [] }, mate_state: { xp: 10 }, dday: { date: '', label: '' } };
  const remote = { wrong_notes: [note(2)], study_stats: { totalQuiz: 2, totalCorrect: 2, totalQuestions: 4, subjectStats: { 수학: { total: 2, correct: 1 } }, recentDates: [] }, mate_state: { xp: 20 }, dday: { date: '2026-12-01', label: '기말' } };
  const merged = sync.mergeStudyData(local, remote);
  assert.deepEqual(Object.keys(merged).sort(), ['dday', 'extras', 'mate_state', 'study_stats', 'wrong_notes']);
  assert.equal(merged.wrong_notes.length, 2);
  assert.equal(merged.mate_state.xp, 20);
  assert.equal(merged.dday.date, '2026-12-01');
  assert.deepEqual(sync.mergeStudyData(merged, remote), merged);
});

test('서버 입력 정규화는 알 수 없는 필드를 버린다', () => {
  const record = sync.normalizeStudyRecord({ wrong_notes: [note(1)], study_stats: { totalQuiz: 'x' }, mate_state: null, dday: null, injected: 'drop' });
  assert.deepEqual(Object.keys(record).sort(), ['dday', 'extras', 'mate_state', 'study_stats', 'wrong_notes']);
  assert.equal(record.study_stats.totalQuiz, 0);
  assert.equal(record.mate_state.xp, 0);
});
