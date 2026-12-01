import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const code = fs.readFileSync(new URL('src/app/lib/review.js', root), 'utf8');
const r = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

const T = '2026-12-01';

test('날짜 계산은 말일과 윤년을 넘어도 맞다', () => {
  assert.equal(r.addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(r.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(r.daysBetween('2026-12-01', '2026-12-08'), 7);
  assert.equal(r.isDateKey('2026-02-29'), false);
  assert.equal(r.isDateKey('2026-2-1'), false);
  assert.match(r.dateKey(new Date(2026, 0, 5)), /^2026-01-05$/);
});

test('복습 정보가 없는 기존 오답은 0번 상자, 오늘 복습 대상이다', () => {
  assert.deepEqual(r.srsOf({ question: 'q' }), { box: 0, due: '', reviews: 0, lastReview: '' });
  assert.equal(r.isDue({ question: 'q' }, T), true);
  assert.equal(r.dueLabel({ question: 'q' }, T), '오늘 복습');
});

test('맞히면 상자가 올라가고 간격이 1, 3, 7, 14, 30일로 늘어난다', () => {
  let item = {};
  const days = [];
  for (let i = 0; i < 6; i++) {
    item = { ...item, ...r.scheduleReview(item, true, T) };
    days.push(r.daysBetween(T, item.due));
  }
  assert.deepEqual(days, [1, 3, 7, 14, 30, 30]);
  assert.equal(item.box, 5);
  assert.equal(item.reviews, 6);
  assert.equal(r.isMastered(item), true);
  assert.equal(r.dueLabel(item, T), '마스터');
});

test('틀리면 0번 상자로 돌아가 내일 다시 나온다', () => {
  const grown = { ...r.scheduleReview({}, true, T), ...{} };
  const high = { box: 4, due: '2026-12-01', reviews: 4, lastReview: '2026-11-17' };
  const failed = r.scheduleReview(high, false, T);
  assert.equal(failed.box, 0);
  assert.equal(failed.due, '2026-12-02');
  assert.equal(failed.reviews, 5);
  assert.equal(r.isDue({ ...high, ...failed }, T), false);
  assert.equal(r.isDue({ ...high, ...failed }, '2026-12-02'), true);
  assert.equal(grown.box, 1);
});

test('원본 항목은 바뀌지 않는다', () => {
  const item = Object.freeze({ box: 1, due: '2026-12-01', reviews: 1, lastReview: '2026-11-30' });
  r.scheduleReview(item, true, T);
  assert.deepEqual({ ...item }, { box: 1, due: '2026-12-01', reviews: 1, lastReview: '2026-11-30' });
});

test('오늘 복습 묶음은 오래 밀린 것과 낮은 상자부터 최대 개수만 고른다', () => {
  const items = [
    { id: 'future', due: '2026-12-05', box: 1 },
    { id: 'late-high', due: '2026-11-20', box: 3 },
    { id: 'late-low', due: '2026-11-20', box: 1 },
    { id: 'new-a' },
    { id: 'today', due: T, box: 0 },
    null,
  ];
  assert.deepEqual(r.pickSession(items, T, 10).map(item => item.id), ['new-a', 'late-low', 'late-high', 'today']);
  assert.deepEqual(r.pickSession(items, T, 2).map(item => item.id), ['new-a', 'late-low']);
  assert.deepEqual(r.pickSession([], T), []);
  assert.equal(r.SESSION_SIZE, 10);
});

test('요약은 복습 대상, 마스터, 가장 가까운 다음 복습일을 센다', () => {
  const items = [
    { id: 1 },
    { id: 2, box: 5, reviews: 3, due: '2027-01-01' },
    { id: 3, box: 1, reviews: 1, due: '2026-12-04' },
    { id: 4, box: 2, reviews: 2, due: '2026-12-03' },
  ];
  assert.deepEqual(r.summarize(items, T), { total: 4, due: 1, mastered: 1, learning: 3, nextDue: '2026-12-03' });
  assert.equal(r.dueLabel(items[3], T), '2일 뒤 복습');
  assert.equal(r.dueLabel({ box: 1, due: '2026-12-02', reviews: 1 }, T), '내일 복습');
});

test('홈 안내용 개수는 오답과 암기 카드의 오늘 복습 대상만 센다', () => {
  const store = {
    wrongNote: JSON.stringify([{ question: 'a' }, { question: 'b', due: '2026-12-09', box: 1, reviews: 1 }]),
    flashDecks: JSON.stringify([{ cards: [{ front: 'x', back: 'y' }, { front: 'p', back: 'q', due: '2027-01-01' }] }, { cards: [{ front: 'm', back: 'n', due: T }] }]),
  };
  const storage = { getItem: key => (key in store ? store[key] : null) };
  assert.deepEqual(r.countDueInStorage(storage, T), { wrong: 1, cards: 2 });
  assert.deepEqual(r.countDueInStorage({ getItem: () => 'not json' }, T), { wrong: 0, cards: 0 });
  assert.deepEqual(r.countDueInStorage({ getItem: () => { throw new Error('blocked'); } }, T), { wrong: 0, cards: 0 });
});
