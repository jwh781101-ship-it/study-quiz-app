import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const code = fs.readFileSync(new URL('src/app/lib/ai-server.js', root), 'utf8')
  .replace(/^import[^\n]+\n/, 'const createClient=(...a)=>globalThis.__client(...a);\n');
const server = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

const INGEST = /ai-usage-dashboard.*\/api\/ingest/;
const schema = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] };

function stubFetch(records, payload) {
  globalThis.fetch = async (url, options) => {
    const target = typeof url === 'string' ? url : url.url;
    records.push({ url: target, options, body: options?.body ? JSON.parse(options.body) : null });
    if (target.includes('generativelanguage.googleapis.com')) return Response.json(payload);
    return Response.json({ ok: true });
  };
}

test('테스트 환경에서는 대시보드로 기록하지 않는다', async () => {
  const records = [];
  stubFetch(records, {});
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.AI_USAGE_INGEST_URL;
  delete process.env.AI_USAGE_INGEST_TOKEN;
  server.logAIUsage({ provider: 'gemini', model: 'gemini-3.5-flash', input_tokens: 1 });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(records.filter(r => INGEST.test(r.url)).length, 0);
});

test('배포 환경에서는 Gemini 호출의 토큰 수를 앱 이름과 함께 남긴다', async () => {
  const records = [];
  stubFetch(records, {
    candidates: [{ content: { parts: [{ text: '{"ok":true}' }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 1234, candidatesTokenCount: 56 },
  });
  process.env.NODE_ENV = 'production';
  process.env.GEMINI_API_KEY = 'test-key';
  const out = await server.askAI({ schema, system: 'system', content: '질문' });
  assert.equal(out.engine.provider, 'gemini');
  await new Promise(r => setTimeout(r, 30));
  const sent = records.filter(r => INGEST.test(r.url));
  assert.equal(sent.length, 1);
  const { body, options } = sent[0];
  assert.equal(body.app, 'aitestu');
  assert.equal(body.provider, 'gemini');
  assert.equal(body.model, 'gemini-4-hydrogen');
  assert.equal(body.input_tokens, 1234);
  assert.equal(body.output_tokens, 56);
  assert.equal(body.kind, 'text');
  assert.equal(body.fallback, false);
  assert.ok(options.headers['x-ingest-token']);
  process.env.NODE_ENV = 'test';
});

test('사진이 섞인 호출은 image로 기록하고, 전송 실패는 조용히 넘어간다', async () => {
  const records = [];
  stubFetch(records, {
    candidates: [{ content: { parts: [{ text: '{"ok":true}' }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 10 },
  });
  process.env.NODE_ENV = 'production';
  await server.askAI({ schema, system: 'system', content: [{ type: 'text', text: '채점' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }] });
  await new Promise(r => setTimeout(r, 30));
  const sent = records.filter(r => INGEST.test(r.url));
  assert.equal(sent[0].body.kind, 'image');

  // 대시보드가 죽어 있어도 본 요청은 그대로 끝난다.
  globalThis.fetch = async (url, options) => {
    const target = typeof url === 'string' ? url : url.url;
    if (INGEST.test(target)) throw new Error('dashboard down');
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 } });
  };
  const out = await server.askAI({ schema, system: 'system', content: '질문' });
  assert.equal(out.data.ok, true);
  process.env.NODE_ENV = 'test';
});

test('Gemini 사용량이 없는 응답도 0으로 기록한다', async () => {
  const records = [];
  stubFetch(records, { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] }, finishReason: 'STOP' }] });
  process.env.NODE_ENV = 'production';
  await server.askAI({ schema, system: 'system', content: '질문' });
  await new Promise(r => setTimeout(r, 30));
  const sent = records.filter(r => INGEST.test(r.url));
  assert.equal(sent[0].body.input_tokens, 0);
  assert.equal(sent[0].body.output_tokens, 0);
  process.env.NODE_ENV = 'test';
});
