// 하루별 학습량(daily)과 단원별 정답률(unitStats) 기록 규칙.
// 브라우저(문제 세트·사진 채점), 서버(부모 리포트), 테스트가 같은 규칙을 쓰도록 의존성 없는 순수 함수로 둔다.
// 병합은 최대값 기준이라 로그인할 때마다 반복해도 수치가 불어나지 않는다.

export const MAX_DAILY_DAYS = 60;
export const MAX_UNITS = 60;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_COUNT = Number.MAX_SAFE_INTEGER - 1000;

const whole = value => (typeof value === 'number' && Number.isFinite(value) ? Math.min(MAX_COUNT, Math.max(0, Math.floor(value))) : 0);
const text = (value, limit) => (typeof value === 'string' ? value.slice(0, limit) : '');
const isPlainObject = value => !!value && typeof value === 'object' && !Array.isArray(value);

// 실제 달력에 있는 날짜만 받는다(2026-02-30 같은 값은 버린다).
export function isRealDay(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value) || value.startsWith('0000-')) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// 한국 시간 기준 오늘 날짜(YYYY-MM-DD). 서버와 기기가 같은 날짜 칸에 기록하도록 함께 쓴다.
export function koreaDay(now = Date.now()) {
  return new Date(now + 9 * 3600000).toISOString().slice(0, 10);
}

// [{ date, quiz, questions, correct }] — 최신 날짜부터 최대 60일.
export function normalizeDaily(raw) {
  const byDate = new Map();
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!isPlainObject(item) || !isRealDay(item.date)) continue;
    const questions = whole(item.questions);
    const correct = Math.min(whole(item.correct), questions);
    const previous = byDate.get(item.date) || { quiz: 0, questions: 0, correct: 0 };
    byDate.set(item.date, {
      date: item.date,
      quiz: Math.max(previous.quiz, whole(item.quiz)),
      questions: Math.max(previous.questions, questions),
      correct: Math.max(previous.correct, correct),
    });
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, MAX_DAILY_DAYS);
}

// [{ subject, unit, total, correct }] — 과목·단원별 누적 정답률. 많아도 60개까지만 남긴다.
export function normalizeUnitStats(raw) {
  const byKey = new Map();
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!isPlainObject(item)) continue;
    const subject = text(item.subject, 30).trim();
    const unit = text(item.unit, 40).trim();
    const total = whole(item.total);
    if ((!subject && !unit) || total <= 0) continue;
    const key = subject + '\u0000' + unit;
    const correct = Math.min(whole(item.correct), total);
    const previous = byKey.get(key) || { subject, unit, total: 0, correct: 0 };
    byKey.set(key, { subject, unit, total: Math.max(previous.total, total), correct: Math.max(previous.correct, correct) });
  }
  return [...byKey.values()].sort((a, b) => b.total - a.total || a.subject.localeCompare(b.subject)).slice(0, MAX_UNITS);
}

// 오늘 칸에 한 세트를 더한다(같은 날 여러 번 풀면 합산).
export function addDailyEntry(current, entry = {}) {
  const date = text(entry.date, 10);
  if (!isRealDay(date)) return normalizeDaily(current);
  const list = normalizeDaily(current);
  const previous = list.find(item => item.date === date) || { date, quiz: 0, questions: 0, correct: 0 };
  const questions = whole(entry.questions);
  const next = {
    date,
    quiz: Math.min(MAX_COUNT, previous.quiz + (entry.quiz === undefined ? 1 : whole(entry.quiz))),
    questions: Math.min(MAX_COUNT, previous.questions + questions),
    correct: Math.min(MAX_COUNT, previous.correct + Math.min(whole(entry.correct), questions)),
  };
  return normalizeDaily([next, ...list.filter(item => item.date !== date)]);
}

// 한 단원의 누적 기록에 한 세트를 더한다.
export function addUnitEntry(current, entry = {}) {
  const subject = text(entry.subject, 30).trim() || '기타';
  const unit = text(entry.unit, 40).trim();
  const questions = whole(entry.questions);
  if (questions <= 0) return normalizeUnitStats(current);
  const list = normalizeUnitStats(current);
  const previous = list.find(item => item.subject === subject && item.unit === unit) || { subject, unit, total: 0, correct: 0 };
  const next = { subject, unit, total: Math.min(MAX_COUNT, previous.total + questions), correct: Math.min(MAX_COUNT, previous.correct + Math.min(whole(entry.correct), questions)) };
  return normalizeUnitStats([next, ...list.filter(item => !(item.subject === subject && item.unit === unit))]);
}

export function mergeDaily(a, b) {
  return normalizeDaily([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]);
}

export function mergeUnitStats(a, b) {
  return normalizeUnitStats([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]);
}
