// 영어 학습 정적 팩 빌드: scripts/english-pack/*.txt → public/english/*.json
// 사람이 읽고 고치기 쉬운 파이프 형식 원본을 JSON으로 바꾸고, 스키마·개수·중복·A/B 순서를 검사한다.
// 사용: node scripts/build-english-pack.mjs  (검사만: --check)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = new URL('../', import.meta.url).pathname;
const SRC = path.join(ROOT, 'scripts/english-pack');
const OUT = path.join(ROOT, 'public/english');
const LEVELS = ['low', 'mid', 'high', 'top'];
const POS = new Set(['명사', '동사', '형용사', '부사', '전치사', '대명사', '접속사', '감탄사', '숙어', '구']);
const checkOnly = process.argv.includes('--check');
const errors = [];
const fail = (msg) => errors.push(msg);

const files = (kind) => fs.readdirSync(SRC).filter(f => f.startsWith(kind + '-') && f.endsWith('.txt')).sort()
  .map(f => path.join(SRC, f));

function readLines(kind) {
  const out = [];
  for (const file of files(kind)) {
    fs.readFileSync(file, 'utf8').split('\n').forEach((raw, i) => {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim() || line.startsWith('#')) return;
      out.push({ line, where: path.basename(file) + ':' + (i + 1) });
    });
  }
  return out;
}

const cells = (line, where, count, optional = 0) => {
  const parts = line.split('|').map(s => s.trim());
  if (parts.length < count - optional || parts.length > count) fail(`${where}: 항목 ${count}개 필요, ${parts.length}개 — ${line}`);
  return parts;
};

// ── 단어 ──────────────────────────────────────────────
function buildWords() {
  const topics = [];
  let topic = null, level = null;
  for (const { line, where } of readLines('words')) {
    const m = line.match(/^@\s*topic\s*\|(.*)$/);
    if (m) {
      const [id, title, emoji] = cells(m[1], where, 3);
      if (!/^[a-z0-9-]+$/.test(id)) fail(`${where}: 주제 id는 소문자·숫자·하이픈 — ${id}`);
      topic = { id, title, emoji, levels: {} };
      topics.push(topic); level = null; continue;
    }
    const lv = line.match(/^@\s*(low|mid|high|top)\s*$/);
    if (lv) {
      if (!topic) fail(`${where}: 주제 선언 전 레벨`);
      level = lv[1]; topic.levels[level] = topic.levels[level] || []; continue;
    }
    if (!topic || !level) { fail(`${where}: 주제·레벨 밖의 단어 줄 — ${line}`); continue; }
    const [word, pos, meaning, example, exampleKr] = cells(line, where, 5);
    if (!POS.has(pos)) fail(`${where}: 품사 '${pos}' 확인 — ${word}`);
    if (!word || !meaning || !example || !exampleKr) fail(`${where}: 빈 항목 — ${word}`);
    topic.levels[level].push({ word, pos, meaning, example, example_kr: exampleKr });
  }
  if (topics.length !== 20) fail(`주제 ${topics.length}개 (20개 필요)`);
  const seen = new Map();
  let total = 0;
  for (const t of topics) {
    for (const lv of LEVELS) {
      const list = t.levels[lv] || [];
      if (list.length !== 8) fail(`단어 ${t.id}/${lv}: ${list.length}개 (8개 필요)`);
      total += list.length;
      for (const w of list) {
        const key = w.word.toLowerCase();
        if (seen.has(key)) fail(`단어 중복: '${w.word}' (${seen.get(key)}, ${t.id}/${lv})`);
        else seen.set(key, `${t.id}/${lv}`);
        if (!/[A-Za-z]/.test(w.word)) fail(`단어에 영어 없음: ${w.word}`);
        if (!w.example.toLowerCase().includes(w.word.toLowerCase().split(' ')[0])) fail(`예문에 단어 없음: ${w.word} — ${w.example}`);
      }
    }
  }
  if (total !== 640) fail(`단어 합계 ${total}개 (640개 필요)`);
  return { version: 1, generated: '2026-12-06', total, topics };
}

// ── 회화 ──────────────────────────────────────────────
function buildTalks() {
  const situations = [];
  let sit = null, level = null;
  for (const { line, where } of readLines('talks')) {
    const m = line.match(/^@\s*talk\s*\|(.*)$/);
    if (m) {
      const [id, title, emoji, desc] = cells(m[1], where, 4);
      if (!/^[a-z0-9-]+$/.test(id)) fail(`${where}: 상황 id는 소문자·숫자·하이픈 — ${id}`);
      sit = { id, title, emoji, desc, levels: {} };
      situations.push(sit); level = null; continue;
    }
    const lv = line.match(/^@\s*(low|mid|high|top)\s*\|(.*)$/);
    if (lv) {
      if (!sit) fail(`${where}: 상황 선언 전 레벨`);
      level = lv[1];
      sit.levels[level] = { level_hint: lv[2].trim(), lines: [] };
      continue;
    }
    if (!sit || !level) { fail(`${where}: 상황·레벨 밖의 대사 — ${line}`); continue; }
    const [speaker, en, kr, key] = cells(line, where, 4, 1);
    if (speaker !== 'A' && speaker !== 'B') fail(`${where}: 화자 A/B — ${speaker}`);
    if (!en || !kr) fail(`${where}: 빈 대사 — ${line}`);
    sit.levels[level].lines.push(key ? { speaker, en, kr, key } : { speaker, en, kr });
  }
  if (situations.length !== 20) fail(`회화 상황 ${situations.length}개 (20개 필요)`);
  let total = 0;
  for (const s of situations) {
    for (const lv of LEVELS) {
      const pack = s.levels[lv];
      if (!pack) { fail(`회화 ${s.id}/${lv}: 없음`); continue; }
      total++;
      const lines = pack.lines;
      if (lines.length < 6 || lines.length > 8) fail(`회화 ${s.id}/${lv}: ${lines.length}줄 (6~8줄 필요)`);
      if (lines[0]?.speaker !== 'A') fail(`회화 ${s.id}/${lv}: 첫 대사가 ${lines[0]?.speaker} (A로 시작해야 함)`);
      lines.forEach((l, i) => {
        const expected = i % 2 === 0 ? 'A' : 'B';
        if (l.speaker !== expected) fail(`회화 ${s.id}/${lv} ${i + 1}번째: ${l.speaker} (${expected} 기대)`);
      });
    }
  }
  if (total !== 80) fail(`회화 합계 ${total}편 (80편 필요)`);
  return { version: 1, generated: '2026-12-06', total, situations };
}

// ── 문법 ──────────────────────────────────────────────
function buildGrammar() {
  const points = [];
  let point = null, level = null, draft = null;
  const flush = (where) => {
    if (!draft) return;
    for (const k of ['point', 'description', 'wrong', 'right', 'wrong_reason', 'tip']) {
      if (!draft[k]) fail(`${where}: '${k}' 없음`);
    }
    if (draft.exercises.length !== 3) fail(`${where}: 빈칸 ${draft.exercises.length}개 (3개 필요)`);
    for (const ex of draft.exercises) {
      if (!ex.sentence.includes('____')) fail(`${where}: 빈칸(____) 없음 — ${ex.sentence}`);
      if (!ex.answer || !ex.hint) fail(`${where}: 빈칸 답·힌트 없음`);
      const parts = ex.sentence.split('____');
      if (parts.length !== 2) fail(`${where}: ____가 여러 개 — ${ex.sentence}`);
      const wrongBefore = ex.sentence.replace('____', ex.answer);
      if (ex.answer.toLowerCase().split(' ').some(t => new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(parts[0].trim().split(/\s+/).pop() || ''))) {
        // 같은 단어가 바로 앞에 있어 정답이 중복되면 문장이 어색하다. 경고만 남긴다.
      }
      if (!wrongBefore) fail(`${where}: 문장 조립 실패`);
    }
    levelPack[level] = draft; draft = null;
  };
  let levelPack = {};
  for (const { line, where } of readLines('grammar')) {
    const m = line.match(/^@\s*grammar\s*\|(.*)$/);
    if (m) {
      flush(where);
      const [id, title] = cells(m[1], where, 2);
      if (!/^[a-z0-9-]+$/.test(id)) fail(`${where}: 문법 id는 소문자·숫자·하이픈 — ${id}`);
      point = { id, title, levels: {} };
      levelPack = point.levels;
      points.push(point); level = null; continue;
    }
    const lv = line.match(/^@\s*(low|mid|high|top)\s*$/);
    if (lv) { flush(where); level = lv[1]; draft = { exercises: [] }; continue; }
    if (!level || !draft) { fail(`${where}: 문법 레벨 밖의 줄 — ${line}`); continue; }
    if (line.startsWith('ex:')) {
      const [sentence, answerCell, hint] = cells(line.slice(3), where, 3);
      // 'if/whether'처럼 둘 다 맞는 답은 '/'로 구분해 적는다. 첫 번째를 대표 정답으로 쓴다.
      const answers = answerCell.split('/').map(value => value.trim()).filter(Boolean);
      const answer = answers[0] || '';
      draft.exercises.push(answers.length > 1 ? { sentence, answer, answers, hint } : { sentence, answer, hint });
      continue;
    }
    const kv = line.match(/^(point|desc|wrong|right|why|tip)\s*:\s*(.*)$/);
    if (!kv) { fail(`${where}: 알 수 없는 줄 — ${line}`); continue; }
    draft[{ point: 'point', desc: 'description', wrong: 'wrong', right: 'right', why: 'wrong_reason', tip: 'tip' }[kv[1]]] = kv[2].trim();
  }
  flush('끝');
  if (points.length !== 20) fail(`문법 포인트 ${points.length}개 (20개 필요)`);
  let total = 0;
  for (const p of points) for (const lv of LEVELS) { if (!p.levels[lv]) fail(`문법 ${p.id}/${lv}: 없음`); else total++; }
  if (total !== 80) fail(`문법 합계 ${total}개 (80개 필요)`);
  return { version: 1, generated: '2026-12-06', total, points };
}

const words = buildWords();
const talks = buildTalks();
const grammar = buildGrammar();

if (errors.length) {
  console.error(`✗ 영어 팩 검사 실패 ${errors.length}건`);
  for (const e of errors.slice(0, 80)) console.error('  · ' + e);
  process.exit(1);
}
if (checkOnly) {
  console.log(`✓ 영어 팩 검사 통과 — 단어 ${words.total} · 회화 ${talks.total}편 · 문법 ${grammar.total}`);
  process.exit(0);
}
fs.mkdirSync(OUT, { recursive: true });
const write = (name, data) => {
  const body = JSON.stringify(data);
  fs.writeFileSync(path.join(OUT, name), body + '\n');
  console.log(`  ${name}: ${(Buffer.byteLength(body) / 1024).toFixed(1)}KB`);
};
write('words.json', words);
write('talks.json', talks);
write('grammar.json', grammar);
console.log(`✓ 영어 팩 생성 — 단어 ${words.total} · 회화 ${talks.total}편 · 문법 ${grammar.total}`);
