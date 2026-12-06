// 정적 영어 팩(public/english/*.json)으로 화면을 고르고 퀴즈를 만드는 순수 함수 모음.
// 서버·AI 호출이 전혀 없다. 컴포넌트와 테스트가 함께 쓴다.
export const LEVEL_IDS = ['low', 'mid', 'high', 'top'];

export function dayIndex(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 1);
  const diff = Math.floor((date.getTime() - start.getTime()) / 86400000);
  return Number.isFinite(diff) ? Math.max(0, diff) : 0;
}

export function pickIndex(seed, length) {
  if (!Number.isFinite(length) || length <= 0) return 0;
  const n = Number.isFinite(seed) ? Math.floor(seed) : 0;
  return ((n % length) + length) % length;
}

// 한 레벨의 모든 주제 단어를 이어 붙인다. (레벨당 20주제 × 8단어 = 160개)
export function levelWords(topics, level) {
  if (!Array.isArray(topics)) return [];
  return topics.flatMap(topic => (topic?.levels?.[level] || []).map(word => ({ ...word, topic: topic.title })));
}

// 단어 팩 + 내 단어장을 합쳐 퀴즈 후보를 만든다. 같은 단어는 한 번만.
export function quizPool(topics, level, bookmarks = []) {
  const seen = new Set();
  const pool = [];
  for (const word of [...levelWords(topics, level), ...(Array.isArray(bookmarks) ? bookmarks : [])]) {
    if (!word || typeof word.word !== 'string' || !word.word.trim() || typeof word.meaning !== 'string' || !word.meaning.trim()) continue;
    const key = word.word.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    pool.push(word);
  }
  return pool;
}

function shuffled(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = pickIndex(random() * (i + 1), i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// 보기 4개를 만들고 정답 위치를 섞는다. 뜻/단어가 같은 보기가 겹치지 않는다.
export function buildQuiz(pool, random = Math.random) {
  if (!Array.isArray(pool) || pool.length < 4) return null;
  const target = pool[pickIndex(random() * pool.length, pool.length)];
  const direction = random() < 0.5 ? 'meaning' : 'word';
  const keyOf = word => (direction === 'word' ? word.meaning.trim() : word.word.trim().toLowerCase());
  const answerKey = keyOf(target);
  const distractors = [];
  for (const word of shuffled(pool, random)) {
    if (distractors.length >= 3) break;
    if (word.word === target.word) continue;
    const key = keyOf(word);
    if (!key || key === answerKey) continue;
    if (distractors.some(d => keyOf(d) === key)) continue;
    distractors.push(word);
  }
  if (distractors.length < 3) return null;
  const choices = shuffled([target, ...distractors], random);
  const options = choices.map(keyOf);
  const answer = keyOf(target);
  const question = direction === 'meaning'
    ? `"${target.meaning}"에 해당하는 영어 단어는?`
    : `"${target.word}"의 뜻으로 알맞은 것은?`;
  const explanation = `${target.word}${target.pos ? ` (${target.pos})` : ''} — ${target.meaning}${target.example ? `\n${target.example}` : ''}`;
  return {
    word: target.word,
    meaning: target.meaning,
    pos: target.pos || '',
    example: target.example || '',
    example_kr: target.example_kr || '',
    direction,
    question,
    options,
    answer,
    explanation,
  };
}

export function grammarAnswerMatches(input, answer, alternatives = null) {
  const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const a = clean(input);
  if (!a) return false;
  const accepted = [answer, ...(Array.isArray(alternatives) ? alternatives : [])].map(clean).filter(Boolean);
  return accepted.includes(a);
}

// 한 빈칸에 인정하는 정답 목록(대표 정답 + 복수 정답). 화면에 'if 또는 whether'처럼 보여 준다.
export function grammarAnswers(exercise) {
  const list = Array.isArray(exercise?.answers) ? exercise.answers : [];
  const all = [exercise?.answer, ...list].map(value => String(value ?? '').trim()).filter(Boolean);
  return [...new Set(all)];
}

// 회화 팩에서 지금 레벨의 한 상황을 고른다.
export function situationAt(situations, index) {
  if (!Array.isArray(situations) || situations.length === 0) return null;
  return situations[pickIndex(index, situations.length)];
}

export function grammarPointAt(points, index) {
  if (!Array.isArray(points) || points.length === 0) return null;
  return points[pickIndex(index, points.length)];
}
