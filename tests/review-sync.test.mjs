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

const note = (id, extra = {}) => ({ id, date: '2026. 11. 29.', subject: '과학', grade: '중2', question: '문제 ' + id, options: null, answer: '정답 ' + id, myAnswer: '', explanation: '해설', ...extra });

test('복습하지 않은 오답은 기존 모양 그대로 정규화된다', () => {
  const normalized = sync.normalizeWrongNote(note(1));
  assert.equal('box' in normalized, false);
  assert.equal('due' in normalized, false);
});

test('복습 일정은 동기화 정규화에서 보존되고 잘못된 값은 보정된다', () => {
  const kept = sync.normalizeWrongNote(note(1, { box: 3, due: '2026-12-08', reviews: 4, lastReview: '2026-12-01' }));
  assert.deepEqual([kept.box, kept.due, kept.reviews, kept.lastReview], [3, '2026-12-08', 4, '2026-12-01']);
  const fixed = sync.normalizeWrongNote(note(2, { box: 99, due: '2026-02-30', reviews: -5, lastReview: 'x' }));
  assert.deepEqual([fixed.box, fixed.due, fixed.reviews, fixed.lastReview], [5, '', 0, '']);
});

test('같은 오답이 두 기기에 있으면 복습을 더 많이 한 쪽의 일정을 쓴다', () => {
  const local = [note(1, { box: 1, due: '2026-12-02', reviews: 1, lastReview: '2026-12-01' })];
  const remote = [note(1, { box: 3, due: '2026-12-08', reviews: 3, lastReview: '2026-12-01' })];
  const merged = sync.mergeWrongNotes(local, remote);
  assert.equal(merged.length, 1);
  assert.deepEqual([merged[0].box, merged[0].due, merged[0].reviews], [3, '2026-12-08', 3]);
  assert.deepEqual(sync.mergeWrongNotes(remote, local)[0].reviews, 3);
  assert.deepEqual(sync.mergeWrongNotes(merged, local), sync.mergeWrongNotes(merged, []));
});

test('id가 달라도 같은 문제와 정답이면 복습 일정이 이어진다', () => {
  const merged = sync.mergeWrongNotes([note(1)], [note(2, { question: '문제 1', answer: '정답 1', box: 2, due: '2026-12-04', reviews: 2, lastReview: '2026-12-01' })]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].reviews, 2);
  assert.equal(merged[0].due, '2026-12-04');
});

test('서버 저장용 정규화도 복습 일정을 유지한다', () => {
  const record = sync.normalizeStudyRecord({ wrong_notes: [note(7, { box: 2, due: '2026-12-04', reviews: 2, lastReview: '2026-12-01' })] });
  assert.equal(record.wrong_notes[0].box, 2);
  assert.equal(record.wrong_notes[0].due, '2026-12-04');
});
