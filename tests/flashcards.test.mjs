import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const reviewURL = 'data:text/javascript;base64,' + Buffer.from(fs.readFileSync(new URL('src/app/lib/review.js', root), 'utf8')).toString('base64');
const code = fs.readFileSync(new URL('src/app/lib/flashcards.js', root), 'utf8').replace("'./review'", JSON.stringify(reviewURL));
const f = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

const T = '2026-12-01';
const quiz = [
  { question: '광합성에 필요한 요소는?', answer: '빛, 물, 이산화탄소', explanation: '식물은 빛 에너지로 포도당을 만든다.', options: ['a', 'b'], type: '객관식' },
  { question: '세포의 에너지 생산 공장은?', answer: '미토콘드리아', explanation: '' },
  { question: '', answer: '빈 질문' },
  { question: '정답 없음', answer: '' },
  null,
];

test('문제를 카드로 바꿀 때 보기는 빼고 질문과 정답·해설만 남긴다', () => {
  const cards = f.cardsFromQuestions(quiz);
  assert.equal(cards.length, 2);
  assert.equal(cards[0].front, '광합성에 필요한 요소는?');
  assert.equal(cards[0].back, '빛, 물, 이산화탄소\n\n식물은 빛 에너지로 포도당을 만든다.');
  assert.equal(cards[1].back, '미토콘드리아');
  assert.equal(cards[0].box, 0);
  assert.equal(cards[0].due, '');
  assert.notEqual(cards[0].id, cards[1].id);
});

test('출처만 설명하는 해설은 카드 뒷면에 넣지 않는다', () => {
  const cards = f.cardsFromQuestions([{ question: '광합성이 일어나는 곳은?', answer: '엽록체', explanation: '원문에 광합성은 엽록체에서 일어난다고 나와 있습니다.' }, { question: '기공의 역할은?', answer: '기체 출입', explanation: '잎 뒷면에 많아 기체가 드나든다.' }]);
  assert.equal(cards[0].back, '엽록체');
  assert.equal(cards[1].back, '기체 출입\n\n잎 뒷면에 많아 기체가 드나든다.');
});

test('오답노트도 같은 방식으로 카드가 된다', () => {
  const cards = f.wrongNotesToCards([{ question: '문제', answer: '답', explanation: '풀이', myAnswer: '내 답' }, { question: '', answer: 'x' }, 'bad']);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].front, '문제');
  assert.match(cards[0].back, /^답\n\n풀이$/);
});

test('덱 정규화는 손상된 값을 걸러내고 개수 한도를 지킨다', () => {
  const many = Array.from({ length: f.MAX_CARDS + 20 }, (_, i) => ({ id: 'c' + i, front: 'q' + i, back: 'a' + i }));
  const decks = f.normalizeDecks([{ id: 'd1', title: '  ', cards: many }, { id: 'd1', title: '중복', cards: [] }, 'x', null, { id: 'd2', title: '둘', cards: [{ front: '앞', back: '' }, { id: 5, front: '앞', back: '뒤' }] }]);
  assert.equal(decks.length, 2);
  assert.equal(decks[0].title, '암기 카드');
  assert.equal(decks[0].cards.length, f.MAX_CARDS);
  assert.equal(decks[1].cards.length, 1);
  assert.equal(typeof decks[1].cards[0].id, 'string');
  assert.deepEqual(f.normalizeDecks('nope'), []);
  assert.equal(f.normalizeDecks(Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, title: 't', cards: [] }))).length, f.MAX_DECKS);
});

test('같은 카드는 중복 추가하지 않고 한도까지만 넣는다', () => {
  const deck = f.makeDeck({ title: '과학', cards: [{ front: '광합성 요소', back: '빛, 물, 이산화탄소' }] });
  const result = f.addCards(deck, [{ front: ' 광합성  요소 ', back: '빛, 물, 이산화탄소' }, { front: '새 카드', back: '새 답' }, { front: '', back: 'x' }]);
  assert.equal(result.added, 1);
  assert.equal(result.deck.cards.length, 2);
  assert.equal(deck.cards.length, 1);
});

test('카드 복습은 해당 카드의 일정만 바꾼다', () => {
  const deck = f.makeDeck({ title: '과학', cards: [{ id: 'a', front: '1', back: '1' }, { id: 'b', front: '2', back: '2' }] });
  const next = f.reviewCard(deck, 'a', true, T);
  assert.equal(next.cards[0].box, 1);
  assert.equal(next.cards[0].due, '2026-12-02');
  assert.equal(next.cards[1].box, 0);
  assert.deepEqual(f.dueCards(next, T).map(card => card.id), ['b']);
  assert.deepEqual(f.dueCards(next, '2026-12-02').map(card => card.id), ['b', 'a']);
  const summary = f.deckSummary(next, T);
  assert.equal(summary.total, 2);
  assert.equal(summary.due, 1);
  assert.deepEqual(f.allCards(next).map(card => card.id), ['b', 'a']);
});

test('덱 저장은 같은 아이디를 갱신하고 새 덱은 맨 앞에 둔다', () => {
  const a = f.makeDeck({ id: 'a', title: 'A', cards: [] });
  const b = f.makeDeck({ id: 'b', title: 'B', cards: [] });
  let list = f.upsertDeck([], a);
  list = f.upsertDeck(list, b);
  assert.deepEqual(list.map(deck => deck.id), ['b', 'a']);
  list = f.upsertDeck(list, { ...a, title: 'A2' });
  assert.deepEqual(list.map(deck => deck.title), ['B', 'A2']);
});
