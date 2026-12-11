import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const serverCode = read('src/app/lib/ai-server.js').replace(/^import[^\n]+\n/, 'const createClient=(...a)=>globalThis.__client(...a);\n');
const serverURL = 'data:text/javascript;base64,' + Buffer.from(serverCode).toString('base64');
await import(serverURL);
const jobsURL = 'data:text/javascript;base64,' + Buffer.from(read('src/app/lib/ai-jobs.js')).toString('base64');
const afterURL = 'data:text/javascript;base64,' + Buffer.from('export const after=fn=>{};').toString('base64');
const routeCode = read('src/app/api/generate/route.js').replace("'../../lib/ai-server'", JSON.stringify(serverURL)).replace("'next/server'", JSON.stringify(afterURL)).replace("'../../lib/ai-jobs'", JSON.stringify(jobsURL));
const { POST } = await import('data:text/javascript;base64,' + Buffer.from(routeCode).toString('base64'));

const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const img = { type: 'image/png', base64: 'iVBORw0KGgo=' };
let calls, geminiQueue, claudeQueue, row;

beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = 'test-only';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  delete process.env.GEMINI_MODEL;
  delete process.env.GEMINI_MODELS;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only';
  calls = []; geminiQueue = []; claudeQueue = [];
  row = { daily_count: 0, last_used_date: today(), photo_daily_count: 0 };
  globalThis.__client = () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'test-user' } } }) },
    from: () => ({
      select() { return this; },
      eq() { return this; },
      maybeSingle: async () => ({ data: { ...row } }),
      update(values) {
        const expected = {};
        return {
          eq(key, value) { expected[key] = value; return this; },
          is(key, value) { expected[key] = value; return this; },
          async select() {
            if ((expected.daily_count ?? null) !== (row.daily_count ?? null)) return { data: [] };
            row = { ...row, ...values };
            return { data: [{}] };
          },
        };
      },
    }),
  });
  globalThis.fetch = async (u, o) => {
    const url = typeof u === 'string' ? u : u.url;
    const body = o?.body ? JSON.parse(o.body) : null;
    calls.push({ url, body });
    if (url.includes('generativelanguage.googleapis.com')) {
      const next = geminiQueue.shift();
      if (next instanceof Error) throw next;
      if (next instanceof Response) return next;
      return Response.json(next || { candidates: [{ content: { parts: [{ text: '{}' }] }, finishReason: 'STOP' }] });
    }
    const next = claudeQueue.shift();
    if (next instanceof Error) throw next;
    return Response.json(next || { stop_reason: 'end_turn', content: [{ type: 'text', text: '{}' }] });
  };
});

const gem = value => ({ candidates: [{ content: { parts: [{ text: typeof value === 'string' ? value : JSON.stringify(value) }] }, finishReason: 'STOP' }] });
const req = body => new Request('https://app.test/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const modelOf = call => decodeURIComponent(call.url.split('/models/')[1].split(':')[0]);
const photoItem = { number: '1', pageIndex: 0, status: 'correct', studentAnswer: '②', correctAnswer: '②', explanation: '맞음', confident: true, studentAnswerState: 'present', correctAnswerKnown: true, questionType: 'multiple_choice', numberBoxCertain: true, answerBoxCertain: true, correctChoiceCertain: true };

test('사진 채점은 Hydrogen 에 low 추론 수준과 줄인 출력 상한을 보낸다', async () => {
  geminiQueue.push(gem({ results: [photoItem] }));
  const r = await POST(req({ operation: 'grade_photo_beta', images: [img], supplement: '' }));
  assert.equal(r.status, 200);
  const call = calls[0];
  assert.equal(modelOf(call), 'gemini-4-hydrogen');
  assert.deepEqual(call.body.generationConfig.thinkingConfig, { thinkingLevel: 'low' });
  assert.equal(call.body.generationConfig.maxOutputTokens, 14000);
});

test('문제 출제는 low, 독립 검수는 medium 으로 보낸다', async () => {
  const questions = [1, 2, 3].map(id => ({ id, type: '객관식', question: '문제 ' + id, options: ['① 하나', '② 둘', '③ 셋', '④ 넷', '⑤ 다섯'], answer: '① 하나', explanation: '해설입니다.', source_quote: '광합성에서 산소를 생성한다.' }));
  geminiQueue.push(gem({ error: '', topic: '광합성', questions }), gem({ ok: true, issues: [], verified_ids: [1, 2, 3] }));
  const r = await POST(req({ operation: 'quiz', sourceText: '광합성에서 산소를 생성한다.', settings: { grade: '중2', subject: '과학', difficulty: 'medium', scope: 'image_only', questionCount: 3, englishType: 'mixed' } }));
  assert.equal(r.status, 200);
  assert.equal(modelOf(calls[0]), 'gemini-4-hydrogen');
  assert.equal(calls[0].body.generationConfig.thinkingConfig.thinkingLevel, 'low');
  assert.equal(calls[1].body.generationConfig.thinkingConfig.thinkingLevel, 'medium');
});

test('주관식 채점은 Flash-Lite 로 먼저 답하고, 실패하면 Hydrogen 으로 폴백한다', async () => {
  geminiQueue.push(new Response(JSON.stringify({ error: { code: 503, message: 'busy' } }), { status: 503, headers: { 'Content-Type': 'application/json' } }));
  geminiQueue.push(gem({ result: '정답', score: 100, feedback: '핵심을 짚었습니다.' }));
  const r = await POST(req({ operation: 'grade', question: { question: '광합성에서 생성되는 기체는?', answer: '산소', explanation: '광합성에서 산소를 생성한다.' }, studentAnswer: '산소' }));
  assert.equal(r.status, 200);
  assert.deepEqual(calls.slice(0, 2).map(modelOf), ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
  assert.equal(calls[0].body.generationConfig.thinkingConfig.thinkingLevel, 'minimal');
  assert.equal((await r.json()).engine.model, 'gemini-4-hydrogen');
});

test('Flash-Lite 응답이 형식에 맞지 않으면 Hydrogen 이 다시 채점한다', async () => {
  geminiQueue.push(gem({ result: '정답', score: 0, feedback: '앞뒤가 맞지 않음' }));
  geminiQueue.push(gem({ result: '정답', score: 100, feedback: '정확합니다.' }));
  const r = await POST(req({ operation: 'grade', question: { question: '1+1?', answer: '2', explanation: '더하기' }, studentAnswer: '2' }));
  assert.equal(r.status, 200);
  assert.deepEqual(calls.map(modelOf), ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
  const body = await r.json();
  assert.equal(body.result, '정답');
  assert.equal(body.feedback, '정확합니다.');
});

test('Flash-Lite 가 성공하면 Hydrogen 을 부르지 않는다', async () => {
  geminiQueue.push(gem({ result: '정답', score: 100, feedback: '좋아요.' }));
  const r = await POST(req({ operation: 'grade', question: { question: '1+1?', answer: '2', explanation: '더하기' }, studentAnswer: '2' }));
  assert.equal(r.status, 200);
  assert.deepEqual(calls.map(modelOf), ['gemini-3.5-flash-lite']);
  assert.equal((await r.json()).engine.model, 'gemini-3.5-flash-lite');
});

// 이 테스트는 모듈 수준의 'thinking 미지원' 기억을 남기므로 파일의 마지막에 둔다.
test('API 가 thinking 설정을 거부하면 같은 모델을 한 번만 thinking 없이 다시 부른다', async () => {
  let attempt = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const url = typeof u === 'string' ? u : u.url;
    const body = o?.body ? JSON.parse(o.body) : null;
    calls.push({ url, body });
    attempt += 1;
    if (attempt === 1) return new Response(JSON.stringify({ error: { code: 400, message: 'Invalid argument: thinkingConfig is not supported' } }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    return Response.json(gem({ results: [photoItem] }));
  };
  try {
    const r = await POST(req({ operation: 'grade_photo_beta', images: [img], supplement: '' }));
    assert.equal(r.status, 200);
    assert.equal(modelOf(calls[0]), 'gemini-4-hydrogen');
    assert.ok(calls[0].body.generationConfig.thinkingConfig);
    assert.equal(modelOf(calls[1]), 'gemini-4-hydrogen');
    assert.equal(calls[1].body.generationConfig.thinkingConfig, undefined);
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = original;
  }
});
