// 학습 기록(오답노트·통계·메이트·목표일) 정규화와 병합 규칙.
// 브라우저와 서버가 같은 규칙을 쓰도록 의존성 없는 순수 함수로만 둔다.
// 병합은 반복 실행해도 값이 불어나지 않아야 한다(로그인할 때마다 병합하므로).
import { createMate, normalizeMate } from './mate';
import { normalizeDecks, MAX_DECKS, MAX_CARDS } from './flashcards';
import { srsOf } from './review';
import { normalizeDaily, normalizeUnitStats, mergeDaily, mergeUnitStats } from './study-daily';

export const MAX_WRONG_NOTES = 100;
export const MAX_RECENT_DATES = 30;
export const MAX_SUBJECTS = 30;

const MAX_COUNT = Number.MAX_SAFE_INTEGER - 1000;
const count = value => (typeof value === 'number' && Number.isFinite(value) ? Math.min(MAX_COUNT, Math.max(0, Math.floor(value))) : 0);
const text = (value, limit) => (typeof value === 'string' ? value.slice(0, limit) : '');
const isPlainObject = value => !!value && typeof value === 'object' && !Array.isArray(value);

export function emptyStudyStats() {
  return { totalQuiz: 0, totalCorrect: 0, totalQuestions: 0, subjectStats: {}, recentDates: [], daily: [], unitStats: [] };
}

function noteId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && value.length <= 100) return value.trim();
  return null;
}

function normalizeKey(value) {
  return String(value == null ? '' : value).normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function normalizeWrongNote(raw) {
  if (!isPlainObject(raw)) return null;
  const question = text(raw.question, 4000);
  if (!question.trim()) return null;
  const options = Array.isArray(raw.options)
    ? raw.options.slice(0, 10).map(option => text(option, 2000)).filter(option => option.trim())
    : null;
  const note = {
    id: noteId(raw.id),
    date: text(raw.date, 40),
    subject: text(raw.subject, 30),
    grade: text(raw.grade, 30),
    question,
    options: options && options.length ? options : null,
    answer: text(raw.answer, 4000),
    myAnswer: text(raw.myAnswer, 4000),
    explanation: text(raw.explanation, 8000),
  };
  // 복습 일정(간격 반복)은 한 번이라도 복습한 오답에만 붙는다. 없으면 기존 모양을 그대로 유지한다.
  if (raw.box != null || raw.due != null || raw.reviews != null || raw.lastReview != null) {
    Object.assign(note, {
      box: Math.min(5, count(raw.box)),
      due: isRealDate(raw.due) ? raw.due : '',
      reviews: count(raw.reviews),
      lastReview: isRealDate(raw.lastReview) ? raw.lastReview : '',
    });
  }
  return note;
}

// 최신순 정렬 기준: 저장 시각이 담긴 숫자 id를 우선하고, 없으면 날짜 문자열을 해석한다.
function noteTime(item) {
  if (typeof item.id === 'number' && Number.isFinite(item.id)) return item.id;
  const match = String(item.date || '').match(/(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})/);
  if (match) return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return 0;
}

const wrongNotePairKey = item => normalizeKey(item.question) + '\u0000' + normalizeKey(item.answer);

export function mergeWrongNotes(local, remote) {
  const list = [
    ...(Array.isArray(local) ? local : []).map(normalizeWrongNote),
    ...(Array.isArray(remote) ? remote : []).map(normalizeWrongNote),
  ];
  const seenIds = new Map();
  const seenPairs = new Map();
  const merged = [];
  // 같은 오답이 두 기기에 있으면 복습을 더 많이 한 쪽의 일정을 쓴다. 병합을 반복해도 값이 불어나지 않는다.
  const keepMoreReviewed = (index, item) => {
    const kept = merged[index];
    if ((item.reviews || 0) > (kept.reviews || 0)) merged[index] = { ...kept, box: item.box, due: item.due, reviews: item.reviews, lastReview: item.lastReview };
  };
  for (const item of list) {
    if (!item) continue;
    const pairKey = wrongNotePairKey(item);
    if (item.id != null && seenIds.has(String(item.id))) { keepMoreReviewed(seenIds.get(String(item.id)), item); continue; }
    // id가 달라도 문제와 정답이 같으면 같은 오답으로 본다.
    if (seenPairs.has(pairKey)) { keepMoreReviewed(seenPairs.get(pairKey), item); continue; }
    if (item.id != null) seenIds.set(String(item.id), merged.length);
    seenPairs.set(pairKey, merged.length);
    merged.push(item);
  }
  merged.sort((a, b) => noteTime(b) - noteTime(a));
  return merged.slice(0, MAX_WRONG_NOTES);
}

export function normalizeStudyStats(raw) {
  const source = isPlainObject(raw) ? raw : {};
  const totalQuestions = count(source.totalQuestions);
  const subjectStats = {};
  const rawSubjects = isPlainObject(source.subjectStats) ? source.subjectStats : {};
  for (const [subject, value] of Object.entries(rawSubjects).slice(0, MAX_SUBJECTS)) {
    if (!subject || subject.length > 30 || !isPlainObject(value)) continue;
    const total = count(value.total);
    subjectStats[subject] = { total, correct: Math.min(count(value.correct), total) };
  }
  const recentDates = Array.isArray(source.recentDates)
    ? [...new Set(source.recentDates.filter(date => typeof date === 'string' && date.length > 0 && date.length <= 40))].slice(0, MAX_RECENT_DATES)
    : [];
  return {
    totalQuiz: count(source.totalQuiz),
    // 정답 수가 문제 수보다 클 수 없도록 보정한다.
    totalCorrect: Math.min(count(source.totalCorrect), totalQuestions),
    totalQuestions,
    subjectStats,
    recentDates,
    // 부모 리포트가 쓰는 하루별·단원별 기록. 예전 기록에는 없으므로 빈 배열로 채운다.
    daily: normalizeDaily(source.daily),
    unitStats: normalizeUnitStats(source.unitStats),
  };
}

// 두 기기의 통계는 각 항목의 최대값을 쓴다. 합산하면 같은 기록을 두 번 더하게 되어
// 로그인할 때마다 수치가 늘어나므로, 반복 병합에 안전한 최대값 기준으로 정합성을 유지한다.
export function mergeStudyStats(local, remote) {
  const a = normalizeStudyStats(local);
  const b = normalizeStudyStats(remote);
  const totalQuestions = Math.max(a.totalQuestions, b.totalQuestions);
  const subjectStats = {};
  for (const source of [a.subjectStats, b.subjectStats]) {
    for (const [subject, value] of Object.entries(source)) {
      const previous = subjectStats[subject] || { total: 0, correct: 0 };
      subjectStats[subject] = {
        total: Math.max(previous.total, value.total),
        correct: Math.min(Math.max(previous.correct, value.correct), Math.max(previous.total, value.total)),
      };
    }
  }
  const recentDates = [...new Set([...a.recentDates, ...b.recentDates])].slice(0, MAX_RECENT_DATES);
  return {
    totalQuiz: Math.max(a.totalQuiz, b.totalQuiz),
    totalCorrect: Math.min(Math.max(a.totalCorrect, b.totalCorrect), totalQuestions),
    totalQuestions,
    subjectStats,
    recentDates,
    daily: mergeDaily(a.daily, b.daily),
    unitStats: mergeUnitStats(a.unitStats, b.unitStats),
  };
}

// 메이트 XP·완료 세트·푼 문제는 최대값을 쓰고, 학습일과 보상 세션은 합집합으로 모은다.
// XP를 더하면 병합을 반복할 때마다 늘어나므로 최대값이 안전하다.
export function mergeMateState(local, remote) {
  const a = normalizeMate(local);
  const b = normalizeMate(remote);
  const xp = Math.max(a.xp, b.xp);
  const later = (left, right) => (!left ? right : !right ? left : left >= right ? left : right);
  const studyDays = [...new Set([...a.studyDays, ...b.studyDays])].sort().slice(-60);
  const rewardedSessions = [...new Set([...a.rewardedSessions, ...b.rewardedSessions])].slice(-200);
  const preferred = a.xp >= b.xp ? a : b;
  const fallback = a.xp >= b.xp ? b : a;
  // 장착 아이템은 더 높은 XP를 가진 기기의 선택을 따르고, 비어 있으면 다른 기기 값을 쓴다.
  const equipped = {
    background: preferred.equipped.background || fallback.equipped.background || 'sky',
    accessory: preferred.equipped.accessory || fallback.equipped.accessory || 'none',
  };
  return normalizeMate({
    ...createMate(),
    version: 1,
    xp,
    totalSessions: Math.max(a.totalSessions, b.totalSessions),
    totalQuestions: Math.max(a.totalQuestions, b.totalQuestions),
    lastStudyDate: later(a.lastStudyDate, b.lastStudyDate),
    studyDays,
    rewardedSessions,
    equipped,
  });
}

const isRealDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export function normalizeDday(raw) {
  const source = isPlainObject(raw) ? raw : {};
  const date = isRealDate(source.date) ? source.date : '';
  return { date, label: date ? text(source.label, 60) : '' };
}

// 목표일은 기기마다 하나뿐이므로, 이 기기에 설정된 값이 있으면 그 값을 유지한다.
export function mergeDday(local, remote) {
  const mine = normalizeDday(local);
  if (mine.date) return mine;
  return normalizeDday(remote);
}

// ---- 암기 카드·영어 단어장·기기 설정(extras) ----
export const MAX_BOOKMARKS = 500;
export const CHARACTER_IDS = ['dog', 'cat', 'bear', 'penguin'];

export function normalizeBookmark(raw) {
  if (!isPlainObject(raw)) return null;
  const word = text(raw.word, 100).trim();
  if (!word) return null;
  const item = { word };
  // 단어장 항목에 앞으로 필드가 늘어도 잃지 않도록 짧은 문자열·숫자 필드는 그대로 둔다.
  for (const [field, value] of Object.entries(raw).slice(0, 20)) {
    if (field === 'word' || field.length > 30) continue;
    if (typeof value === 'string') item[field] = value.slice(0, 1500);
    else if (typeof value === 'number' && Number.isFinite(value)) item[field] = value;
  }
  return item;
}

export function normalizeBookmarks(raw) {
  const seen = new Set();
  const list = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const item = normalizeBookmark(entry);
    if (!item || seen.has(item.word)) continue;
    seen.add(item.word);
    list.push(item);
    if (list.length >= MAX_BOOKMARKS) break;
  }
  return list;
}

export function normalizePrefs(raw) {
  const source = isPlainObject(raw) ? raw : {};
  return {
    character: CHARACTER_IDS.includes(source.character) ? source.character : '',
    hideMate: source.hideMate === '1' || source.hideMate === '0' ? source.hideMate : '',
  };
}

export function normalizeExtras(raw) {
  const source = isPlainObject(raw) ? raw : {};
  return {
    flash_decks: normalizeDecks(source.flash_decks),
    bookmarks: normalizeBookmarks(source.bookmarks),
    prefs: normalizePrefs(source.prefs),
  };
}

// 같은 카드가 두 기기에 있으면 복습을 더 많이 한 쪽의 일정을 쓴다(반복 병합해도 값이 불어나지 않는다).
function mergeDeck(a, b) {
  const cards = [];
  const index = new Map();
  for (const card of [...a.cards, ...b.cards]) {
    if (index.has(card.id)) {
      const at = index.get(card.id);
      if (srsOf(card).reviews > srsOf(cards[at]).reviews) cards[at] = { ...cards[at], ...srsOf(card) };
      continue;
    }
    index.set(card.id, cards.length);
    cards.push(card);
  }
  return { ...a, cards: cards.slice(0, MAX_CARDS) };
}

export function mergeDecks(local, remote) {
  const decks = [];
  const index = new Map();
  for (const deck of [...normalizeDecks(local), ...normalizeDecks(remote)]) {
    if (index.has(deck.id)) {
      const at = index.get(deck.id);
      decks[at] = mergeDeck(decks[at], deck);
      continue;
    }
    index.set(deck.id, decks.length);
    decks.push(deck);
  }
  decks.sort((x, y) => y.createdAt - x.createdAt);
  return decks.slice(0, MAX_DECKS);
}

export function mergeBookmarks(local, remote) {
  return normalizeBookmarks([...normalizeBookmarks(local), ...normalizeBookmarks(remote)]);
}

// 기기 설정은 이 기기에 값이 있으면 그 값을, 없으면 계정 값을 쓴다.
export function mergePrefs(local, remote) {
  const a = normalizePrefs(local);
  const b = normalizePrefs(remote);
  return { character: a.character || b.character, hideMate: a.hideMate || b.hideMate };
}

export function mergeExtras(local, remote) {
  const mine = isPlainObject(local) ? local : {};
  const theirs = isPlainObject(remote) ? remote : {};
  return {
    flash_decks: mergeDecks(mine.flash_decks, theirs.flash_decks),
    bookmarks: mergeBookmarks(mine.bookmarks, theirs.bookmarks),
    prefs: mergePrefs(mine.prefs, theirs.prefs),
  };
}

export function normalizeStudyRecord(raw) {
  const source = isPlainObject(raw) ? raw : {};
  return {
    wrong_notes: mergeWrongNotes(source.wrong_notes, []),
    study_stats: normalizeStudyStats(source.study_stats),
    mate_state: normalizeMate(source.mate_state),
    dday: normalizeDday(source.dday),
    extras: normalizeExtras(source.extras),
  };
}

// 두 기기에서 동시에 바뀐 경우에만 쓰는 합집합 병합. 한쪽만 바뀐 경우에는 삭제가 그대로 전해지도록 병합하지 않고 덮어쓴다.
export function mergeStudyData(local, remote) {
  const mine = isPlainObject(local) ? local : {};
  const theirs = isPlainObject(remote) ? remote : {};
  return {
    wrong_notes: mergeWrongNotes(mine.wrong_notes, theirs.wrong_notes),
    study_stats: mergeStudyStats(mine.study_stats, theirs.study_stats),
    mate_state: mergeMateState(mine.mate_state, theirs.mate_state),
    dday: mergeDday(mine.dday, theirs.dday),
    extras: mergeExtras(mine.extras, theirs.extras),
  };
}
