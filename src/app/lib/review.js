// 오답 복습과 암기 카드가 함께 쓰는 간격 반복(라이트너 상자) 규칙.
// 브라우저와 테스트가 같은 규칙을 쓰도록 의존성 없는 순수 함수로만 둔다.

// 상자 번호 0~5. 맞히면 한 칸 올라가고 아래 일수만큼 뒤에 다시 나온다. 틀리면 0번 상자로 돌아가 내일 다시 나온다.
export const INTERVALS = Object.freeze([0, 1, 3, 7, 14, 30]);
export const MAX_BOX = INTERVALS.length - 1;
export const SESSION_SIZE = 10;

const pad = n => String(n).padStart(2, '0');

// 기기의 현재 날짜를 YYYY-MM-DD로 만든다(복습 일정은 사용자의 하루 기준이어야 한다).
export function dateKey(date = new Date()) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

export function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function addDays(key, days) {
  const base = isDateKey(key) ? key : dateKey();
  const date = new Date(base + 'T00:00:00.000Z');
  date.setUTCDate(date.getUTCDate() + Math.max(0, Math.floor(days) || 0));
  return date.toISOString().slice(0, 10);
}

export function daysBetween(fromKey, toKey) {
  if (!isDateKey(fromKey) || !isDateKey(toKey)) return 0;
  return Math.round((Date.parse(toKey + 'T00:00:00.000Z') - Date.parse(fromKey + 'T00:00:00.000Z')) / 86400000);
}

const count = value => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);

// 복습 정보가 없는 기존 항목은 0번 상자, 오늘 복습 대상으로 본다.
export function srsOf(item) {
  const source = item && typeof item === 'object' ? item : {};
  const box = Math.min(MAX_BOX, count(source.box));
  return {
    box,
    due: isDateKey(source.due) ? source.due : '',
    reviews: count(source.reviews),
    lastReview: isDateKey(source.lastReview) ? source.lastReview : '',
  };
}

export function isDue(item, today = dateKey()) {
  const { due } = srsOf(item);
  return !due || due <= today;
}

export function isMastered(item) {
  const { box, reviews } = srsOf(item);
  return box >= MAX_BOX && reviews > 0;
}

// 복습 결과를 반영한 새 복습 정보를 돌려준다(원본은 바꾸지 않는다).
export function scheduleReview(item, correct, today = dateKey()) {
  const current = srsOf(item);
  const box = correct ? Math.min(MAX_BOX, current.box + 1) : 0;
  const due = correct ? addDays(today, INTERVALS[box]) : addDays(today, 1);
  return { box, due, reviews: current.reviews + 1, lastReview: today };
}

// 오늘 복습할 항목을 오래 밀린 것, 낮은 상자 순으로 골라 한 번에 limit개만 묶는다.
export function pickSession(items, today = dateKey(), limit = SESSION_SIZE) {
  const list = (Array.isArray(items) ? items : []).filter(item => item && isDue(item, today));
  return list
    .map((item, index) => ({ item, index, due: srsOf(item).due || '0000-00-00', box: srsOf(item).box }))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.box - b.box || a.index - b.index))
    .slice(0, Math.max(1, limit))
    .map(entry => entry.item);
}

export function summarize(items, today = dateKey()) {
  const list = Array.isArray(items) ? items : [];
  let due = 0;
  let mastered = 0;
  let nextDue = '';
  for (const item of list) {
    if (isDue(item, today)) due++;
    else {
      const { due: day } = srsOf(item);
      if (!nextDue || day < nextDue) nextDue = day;
    }
    if (isMastered(item)) mastered++;
  }
  return { total: list.length, due, mastered, learning: list.length - mastered, nextDue };
}

// 다음 복습 일정을 사람이 읽는 말로 바꾼다.
export function dueLabel(item, today = dateKey()) {
  if (isMastered(item) && !isDue(item, today)) return '마스터';
  const { due } = srsOf(item);
  if (!due || due <= today) return '오늘 복습';
  const days = daysBetween(today, due);
  return days <= 1 ? '내일 복습' : days + '일 뒤 복습';
}

// 홈 화면 안내용: 기기에 저장된 오답과 암기 카드 중 오늘 복습할 개수.
export function countDueInStorage(storage, today = dateKey()) {
  const read = key => {
    try {
      const parsed = JSON.parse(storage.getItem(key) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const wrong = read('wrongNote').filter(item => item && typeof item === 'object' && isDue(item, today)).length;
  const cards = read('flashDecks').reduce((sum, deck) => {
    const list = deck && Array.isArray(deck.cards) ? deck.cards : [];
    return sum + list.filter(card => card && typeof card === 'object' && isDue(card, today)).length;
  }, 0);
  return { wrong, cards };
}
