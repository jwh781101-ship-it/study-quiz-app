import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const toDataURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
const dailyLib = await import(toDataURL(read('src/app/lib/study-daily.js')));
const dailyURL = toDataURL(read('src/app/lib/study-daily.js'));
const recordLib = await import(toDataURL(read('src/app/lib/photo-record.js').replace("'./study-daily.js'", JSON.stringify(dailyURL))));
const { photoWrongNotes, photoCounts, applyPhotoStats } = recordLib;
const { koreaDay } = dailyLib;

const graded = {
  results: [
    { number: '1', status: 'correct', studentAnswer: '②', correctAnswer: '②', explanation: '맞음' },
    { number: '2', status: 'incorrect', studentAnswer: '①', correctAnswer: '③', explanation: '틀림' },
    { number: '3', status: 'unanswered', studentAnswer: '', correctAnswer: '⑤', explanation: '안 씀' },
    { number: '4', status: 'unclear', studentAnswer: '?', correctAnswer: '', explanation: '' },
  ],
};

test('사진 채점: 오답·미작성만 오답노트 항목이 되고 확인 필요는 빠진다', () => {
  const notes = photoWrongNotes(graded, { subject: '과학', grade: '중2', date: '2026. 12. 6.', now: 1000 });
  assert.equal(notes.length, 2);
  assert.deepEqual(notes.map(note => note.id), [1001, 1002]);
  assert.deepEqual(notes.map(note => note.question), ['2 문제 · 사진 답안', '3 문제 · 사진 답안']);
  assert.equal(notes[0].subject, '과학');
  assert.equal(notes[0].grade, '중2');
  assert.equal(notes[0].answer, '③');
  assert.equal(notes[0].myAnswer, '①');
  assert.equal(notes[0].options, null);
  assert.equal(notes[1].myAnswer, '');
});

test('사진 채점: 번호가 없으면 순서로 문제를 가리키고, 과목·학년 기본값이 있다', () => {
  const notes = photoWrongNotes({ results: [{ status: 'incorrect', studentAnswer: 'x', correctAnswer: 'y' }] }, { date: '2026. 12. 6.' });
  assert.equal(notes.length, 1);
  assert.equal(notes[0].question, '1번째 문제 · 사진 답안');
  assert.equal(notes[0].subject, '기타');
  assert.equal(notes[0].grade, '');
});

test('사진 채점: 정답·오답·미작성만 문항 수에 넣고 확인 필요는 제외한다', () => {
  assert.deepEqual(photoCounts(graded), { total: 3, correct: 1 });
  assert.deepEqual(photoCounts({ results: [] }), { total: 0, correct: 0 });
});

test('사진 채점 통계는 문제 세트와 같은 모양으로 한 번 더한다', () => {
  const before = { totalQuiz: 2, totalCorrect: 3, totalQuestions: 10, subjectStats: { 과학: { total: 10, correct: 3 } }, recentDates: ['2026. 12. 5.'] };
  const next = applyPhotoStats(before, { subject: '과학', counts: { total: 3, correct: 1 }, date: '2026. 12. 6.' });
  assert.deepEqual(next, {
    totalQuiz: 3,
    totalCorrect: 4,
    totalQuestions: 13,
    subjectStats: { 과학: { total: 13, correct: 4 } },
    recentDates: ['2026. 12. 6.', '2026. 12. 5.'],
    daily: [{ date: koreaDay(), quiz: 1, questions: 3, correct: 1 }],
    unitStats: [],
  });
  assert.equal(applyPhotoStats(before, { subject: '과학', counts: { total: 0, correct: 0 } }), null);
  assert.equal(applyPhotoStats(null, { subject: '수학', counts: { total: 2, correct: 2 }, date: '2026. 12. 6.' }).subjectStats.수학.total, 2);
});

test('사진 채점 화면은 결과를 오답노트·통계에 저장하고 동기화를 유발한다', () => {
  const source = read('src/app/PhotoGrader.js');
  assert.match(source, /photoWrongNotes\(/);
  assert.match(source, /applyPhotoStats\(/);
  assert.match(source, /localStorage\.setItem\('wrongNote'/);
  assert.match(source, /localStorage\.setItem\('studyStats'/);
  assert.match(source, /queueStudyPush\(\)/);
  assert.match(source, /meta:\{supplement:supplement\.trim\(\),subject,grade:gradeLevel\}/, '진행 중 작업에 과목·학년을 남겨 복원할 때도 같은 과목으로 기록해야 한다');
});
