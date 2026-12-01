// 암기 카드 덱 정규화와 만들기·복습 규칙. 저장은 이 기기의 localStorage('flashDecks')에만 한다.
import { dateKey, isDue, isMastered, pickSession, scheduleReview, srsOf, summarize } from './review';

export const DECK_KEY = 'flashDecks';
export const MAX_DECKS = 30;
export const MAX_CARDS = 300;
export const WRONG_DECK_ID = 'wrong-cards';

const text = (value, limit) => (typeof value === 'string' ? value.slice(0, limit) : '');
const isPlainObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const SOURCE_NOTE = /(원문|제공된 자료|입력한 내용|본문|제시문|지문|자료)(에서|에는|에|은|는|의|을|를)/;
const key = value => String(value == null ? '' : value).normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();

export function newId(prefix = 'c') {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

export function normalizeCard(raw) {
  if (!isPlainObject(raw)) return null;
  const front = text(raw.front, 1500).trim();
  const back = text(raw.back, 3000).trim();
  if (!front || !back) return null;
  const srs = srsOf(raw);
  const id = typeof raw.id === 'string' && raw.id.trim() && raw.id.length <= 100 ? raw.id.trim() : newId('c');
  return { id, front, back, ...srs };
}

export function normalizeDeck(raw) {
  if (!isPlainObject(raw)) return null;
  const seen = new Set();
  const cards = [];
  for (const entry of Array.isArray(raw.cards) ? raw.cards : []) {
    const card = normalizeCard(entry);
    if (!card || seen.has(card.id)) continue;
    seen.add(card.id);
    cards.push(card);
    if (cards.length >= MAX_CARDS) break;
  }
  const id = typeof raw.id === 'string' && raw.id.trim() && raw.id.length <= 100 ? raw.id.trim() : newId('d');
  const title = text(raw.title, 60).trim() || '암기 카드';
  return {
    id,
    title,
    subject: text(raw.subject, 30),
    grade: text(raw.grade, 30),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    cards,
  };
}

export function normalizeDecks(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const decks = [];
  for (const entry of raw) {
    const deck = normalizeDeck(entry);
    if (!deck || seen.has(deck.id)) continue;
    seen.add(deck.id);
    decks.push(deck);
    if (decks.length >= MAX_DECKS) break;
  }
  return decks;
}

// 객관식은 보기를 빼고 질문만 앞면에 둔다(보기 없이 떠올려 보게 하는 것이 암기에 맞다).
export function cardsFromQuestions(questions) {
  const cards = [];
  for (const q of Array.isArray(questions) ? questions : []) {
    if (!isPlainObject(q)) continue;
    const front = text(q.question, 1500).trim();
    const answer = text(q.answer, 1500).trim();
    if (!front || !answer) continue;
    // '원문에서 ~라고 설명합니다' 같은 출처 설명은 암기에 도움이 되지 않아 뒷면에 넣지 않는다.
    const raw = text(q.explanation, 600).trim();
    const explanation = SOURCE_NOTE.test(raw) ? '' : raw;
    const card = normalizeCard({ front, back: explanation ? answer + '\n\n' + explanation : answer });
    if (card) cards.push(card);
  }
  return cards;
}

export function wrongNotesToCards(notes) {
  return cardsFromQuestions((Array.isArray(notes) ? notes : []).map(note => (isPlainObject(note) ? { question: note.question, answer: note.answer, explanation: note.explanation } : null)));
}

export function makeDeck({ title, subject = '', grade = '', cards = [], id } = {}) {
  return normalizeDeck({ id: id || newId('d'), title, subject, grade, createdAt: Date.now(), cards });
}

// 같은 앞면·뒷면이 이미 있으면 건너뛰고 카드 수 한도까지만 추가한다.
export function addCards(deck, cards) {
  const have = new Set(deck.cards.map(card => key(card.front) + '\u0000' + key(card.back)));
  const next = [...deck.cards];
  let added = 0;
  for (const card of Array.isArray(cards) ? cards : []) {
    const normalized = normalizeCard(card);
    if (!normalized || next.length >= MAX_CARDS) continue;
    const pair = key(normalized.front) + '\u0000' + key(normalized.back);
    if (have.has(pair)) continue;
    have.add(pair);
    next.push(normalized);
    added++;
  }
  return { deck: { ...deck, cards: next }, added };
}

export function upsertDeck(decks, deck) {
  const list = normalizeDecks(decks);
  const index = list.findIndex(entry => entry.id === deck.id);
  if (index >= 0) {
    list[index] = deck;
    return list;
  }
  return [deck, ...list].slice(0, MAX_DECKS);
}

export function reviewCard(deck, cardId, correct, today = dateKey()) {
  return { ...deck, cards: deck.cards.map(card => (card.id === cardId ? { ...card, ...scheduleReview(card, correct, today) } : card)) };
}

export function deckSummary(deck, today = dateKey()) {
  return summarize(deck.cards, today);
}

export function dueCards(deck, today = dateKey(), limit = 20) {
  return pickSession(deck.cards, today, limit);
}

// 오늘 복습 대상이 없어도 전체를 한 번 훑어보고 싶을 때 쓰는 묶음(섞지 않고 상자 낮은 순).
export function allCards(deck, limit = 30) {
  return deck.cards
    .map((card, index) => ({ card, index, box: srsOf(card).box }))
    .sort((a, b) => a.box - b.box || a.index - b.index)
    .slice(0, Math.max(1, limit))
    .map(entry => entry.card);
}

export { isDue, isMastered };
