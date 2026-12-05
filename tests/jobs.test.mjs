import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
const root = new URL('../', import.meta.url);

// ai-server 는 Supabase 클라이언트를 globalThis.__client 로 바꿔 끼운다.
const serverCode = fs.readFileSync(new URL('src/app/lib/ai-server.js', root), 'utf8').replace(/^import[^\n]+\n/, 'const createClient=(...a)=>globalThis.__client(...a);\n');
const serverURL = 'data:text/javascript;base64,' + Buffer.from(serverCode).toString('base64');
const server = await import(serverURL);
// ai-jobs 는 node:crypto 만 쓰므로 그대로 불러온다.
const jobsURL = 'data:text/javascript;base64,' + Buffer.from(fs.readFileSync(new URL('src/app/lib/ai-jobs.js', root), 'utf8')).toString('base64');
const jobs = await import(jobsURL);
// next/server 의 after() 는 테스트에서 실행 대기열에 넣고 직접 실행한다.
const afterURL = 'data:text/javascript;base64,' + Buffer.from('export const after=fn=>{globalThis.__after.push(fn);};').toString('base64');
const routeCode = fs.readFileSync(new URL('src/app/api/generate/route.js', root), 'utf8')
  .replace("'../../lib/ai-server'", JSON.stringify(serverURL))
  .replace("'next/server'", JSON.stringify(afterURL))
  .replace("'../../lib/ai-jobs'", JSON.stringify(jobsURL));
const { POST } = await import('data:text/javascript;base64,' + Buffer.from(routeCode).toString('base64'));
const jobRouteCode = fs.readFileSync(new URL('src/app/api/jobs/[id]/route.js', root), 'utf8')
  .replace("'../../../lib/ai-server'", JSON.stringify(serverURL))
  .replace("'../../../lib/ai-jobs'", JSON.stringify(jobsURL));
const jobRoute = await import('data:text/javascript;base64,' + Buffer.from(jobRouteCode).toString('base64'));

let calls, queue, row, store, options, afterTasks;
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

function usageApi() {
  return {
    select() { return this; },
    eq() { return this; },
    maybeSingle: async () => ({ data: { ...row }, error: null }),
    update(v) {
      const expected = {};
      return {
        eq(k, val) { expected[k] = val; return this; },
        is(k, val) { expected[k] = val; return this; },
        async select() {
          if ((expected.daily_count ?? null) !== (row.daily_count ?? null) || (expected.last_used_date ?? null) !== (row.last_used_date ?? null)) return { data: [] };
          row = { ...row, ...v };
          return { data: [{ ip: 'test' }] };
        },
      };
    },
  };
}
function jobApi() {
  return {
    insert(values) {
      return {
        select() {
          return {
            single: async () => {
              if (options.insertError) return { data: null, error: options.insertError };
              const id = options.id || randomUUID();
              store.set(id, { ...values, created_at: new Date().toISOString() });
              return { data: { id }, error: null };
            },
          };
        },
      };
    },
    update(values) {
      return {
        eq: async (column, value) => {
          calls.push(['update', column, value, values]);
          if (options.updateError) return { error: options.updateError };
          const existing = store.get(value);
          if (existing) store.set(value, { ...existing, ...values });
          return { error: null };
        },
      };
    },
    select() {
      return {
        eq() {
          return {
            maybeSingle: async () => {
              if (options.selectError) return { data: null, error: options.selectError };
              const value = store.get(options.id || [...store.keys()][0]);
              return { data: value ? { token_hash: value.token_hash, status: value.status, result: value.result ?? null, error_message: value.error_message ?? null, kind: value.kind, created_at: value.created_at } : null, error: null };
            },
          };
        },
      };
    },
  };
}

beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = 'test-only';
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  delete process.env.GEMINI_MODELS;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only';
  calls = []; queue = []; store = new Map(); options = {}; afterTasks = [];
  globalThis.__after = afterTasks;
  row = { daily_count: 0, last_used_date: today() };
  globalThis.__client = () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'test-user' } }, error: null }) },
    from: table => (table === 'ai_jobs' ? jobApi() : usageApi()),
  });
  globalThis.fetch = async () => {
    const next = queue.shift();
    if (next instanceof Error) throw next;
    return Response.json(next || { content: [{ type: 'text', text: '{}' }], stop_reason: 'end_turn' });
  };
});

const model = v => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(v) }] });
const q = (id = 1) => ({ id, type: '객관식', question: '문제 ' + id, options: ['① 산소', '② 물', '③ 포도당', '④ 빛', '⑤ 질소'], answer: '① 산소', explanation: '광합성에서 산소를 생성한다.', source_quote: '광합성에서 산소를 생성한다.' });
const quiz = () => ({ topic: '광합성', questions: [q(1), q(2), q(3)] });
const quizBody = () => ({ operation: 'quiz', sourceText: '광합성에서 산소를 생성한다.', settings: { grade: '중2', subject: '과학', difficulty: 'medium', scope: 'image_only', questionCount: 3, englishType: 'mixed' } });
const req = body => new Request('https://app.test/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
// Job 처리를 요청하는 클라이언트(새 앱 버전)와 같은 헤더를 붙인다.
const jobReq = body => new Request('https://app.test/api/generate', { method: 'POST', headers: { 'content-type': 'application/json', 'x-job-mode': '1' }, body: JSON.stringify(body) });

// ---- ai-jobs 단위 ----
test('요청 operation 을 작업 종류로 바꾸고 지원하지 않는 것은 비운다', () => {
  assert.equal(jobs.jobKindFor('quiz'), 'quiz');
  assert.equal(jobs.jobKindFor('quiz_photos'), 'quiz');
  assert.equal(jobs.jobKindFor('solve'), 'solve');
  assert.equal(jobs.jobKindFor('solve_photos'), 'solve');
  assert.equal(jobs.jobKindFor('photo_chat_solve'), 'solve');
  assert.equal(jobs.jobKindFor('grade_photo_beta'), 'photo_grade');
  for (const operation of ['grade', 'extract', 'photo_chat_quiz', 'nope', undefined]) assert.equal(jobs.jobKindFor(operation), null);
});

test('jobToken 은 매번 새로 만들고 DB 에는 sha256 만 남긴다', () => {
  const a = jobs.newJobToken(), b = jobs.newJobToken();
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9_-]{40,}$/);
  const hash = jobs.hashJobToken(a);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.notEqual(hash, a);
  assert.equal(jobs.hashJobToken(a), createHash('sha256').update(a).digest('hex'));
});

test('createJob 은 pending 행을 만들고 id 를 돌려준다', async () => {
  const db = globalThis.__client();
  const token = jobs.newJobToken();
  const created = await jobs.createJob(db, { kind: 'quiz', tokenHash: jobs.hashJobToken(token) });
  assert.ok(jobs.isJobId(created.id));
  const saved = store.get(created.id);
  assert.equal(saved.status, 'pending');
  assert.equal(saved.kind, 'quiz');
  assert.equal(saved.token_hash, jobs.hashJobToken(token));
  assert.equal(saved.token_hash.includes(token), false);
});

test('createJob 은 테이블이 없거나 잘못된 종류면 예외로 알려 폴백하게 한다', async () => {
  const db = globalThis.__client();
  options.insertError = { code: '42P01', message: 'relation "public.ai_jobs" does not exist' };
  await assert.rejects(() => jobs.createJob(db, { kind: 'quiz', tokenHash: 'x' }), error => jobs.isMissingJobsTable(error));
  options = {};
  await assert.rejects(() => jobs.createJob(db, { kind: 'nope', tokenHash: 'x' }));
  await assert.rejects(() => jobs.createJob(null, { kind: 'quiz', tokenHash: 'x' }));
});

test('loadJob 은 토큰이 맞을 때만 상태와 결과를 돌려준다', async () => {
  const db = globalThis.__client();
  const token = jobs.newJobToken();
  const { id } = await jobs.createJob(db, { kind: 'quiz', tokenHash: jobs.hashJobToken(token) });
  assert.equal((await jobs.loadJob(db, id, 'a'.repeat(43))).status, 'not_found');
  assert.equal((await jobs.loadJob(db, id, '')).status, 'not_found');
  assert.equal((await jobs.loadJob(db, 'not-a-uuid', token)).status, 'not_found');
  assert.equal((await jobs.loadJob(db, id, token)).status, 'pending');
  await jobs.finishJob(db, id, { topic: '광합성', questions: [1, 2, 3] });
  const done = await jobs.loadJob(db, id, token);
  assert.equal(done.status, 'done');
  assert.deepEqual(done.result, { topic: '광합성', questions: [1, 2, 3] });
  await jobs.failJob(db, id, '모델 응답 형식을 확인하지 못했습니다.');
  const failed = await jobs.loadJob(db, id, token);
  assert.equal(failed.status, 'error');
  assert.match(failed.error, /형식을 확인하지 못했습니다/);
  assert.equal(store.get(id).result, null);
});

test('loadJob 은 테이블이 없으면 unavailable 로 답한다', async () => {
  const db = globalThis.__client();
  options.selectError = { code: 'PGRST205', message: "Could not find the table 'public.ai_jobs' in the schema cache" };
  assert.equal((await jobs.loadJob(db, randomUUID(), jobs.newJobToken())).status, 'unavailable');
  assert.equal((await jobs.loadJob(null, randomUUID(), jobs.newJobToken())).status, 'unavailable');
});

test('작업 오류 문구는 주소와 긴 난수를 가린다', () => {
  const error = new server.AppError('AI 서비스 요청에 실패했습니다. https://internal.example/x token=abcdefghijklmnopqrstuvwxyz012345', 502);
  const text = jobs.jobErrorText(error);
  assert.match(text, /AI 서비스 요청에 실패했습니다/);
  assert.doesNotMatch(text, /internal\.example/);
  assert.doesNotMatch(text, /abcdefghijklmnopqrstuvwxyz012345/);
  assert.match(jobs.jobErrorText(new Error('secret internals')), /잠시 후 다시 시도해 주세요/);
});

// ---- 생성 라우트의 Job 접수 ----
test('출제 요청은 202 와 jobToken 을 돌려주고 after() 에서 결과를 저장한다', async () => {
  queue.push(model({ error: '', ...quiz() }), model({ ok: true, issues: [], verified_ids: [1, 2, 3] }));
  const response = await POST(jobReq(quizBody()));
  assert.equal(response.status, 202);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const accepted = await response.json();
  assert.equal(accepted.status, 'pending');
  assert.equal(accepted.kind, 'quiz');
  assert.ok(jobs.isJobId(accepted.jobId));
  assert.equal(store.size, 1);
  const saved = store.get(accepted.jobId);
  assert.equal(saved.status, 'pending');
  assert.equal(saved.token_hash, jobs.hashJobToken(accepted.jobToken));
  assert.notEqual(saved.token_hash, accepted.jobToken);
  assert.equal(row.daily_count, 4, '사용량은 접수 시점에 한 번만 예약한다');
  assert.equal(afterTasks.length, 1);
  // 아직 결과는 없다.
  const pending = await jobRoute.GET(new Request('https://app.test/api/jobs/' + accepted.jobId, { headers: { 'x-job-token': accepted.jobToken } }), { params: Promise.resolve({ id: accepted.jobId }) });
  assert.equal(pending.status, 200);
  assert.equal((await pending.json()).status, 'pending');
  // after() 작업을 실행하면 백그라운드에서 출제·검수를 끝내고 결과를 저장한다.
  await afterTasks[0]();
  assert.equal(store.get(accepted.jobId).status, 'done');
  assert.equal(store.get(accepted.jobId).result.questions.length, 3);
  const done = await jobRoute.GET(new Request('https://app.test/api/jobs/' + accepted.jobId, { headers: { 'x-job-token': accepted.jobToken } }), { params: Promise.resolve({ id: accepted.jobId }) });
  const body = await done.json();
  assert.equal(body.status, 'done');
  assert.equal(body.result.questions.length, 3);
  assert.equal(row.daily_count, 4, '백그라운드 처리에서 사용량을 다시 차감하지 않는다');
});

test('잘못된 토큰으로는 작업 내용을 볼 수 없다', async () => {
  queue.push(model({ error: '', ...quiz() }), model({ ok: true, issues: [], verified_ids: [1, 2, 3] }));
  const accepted = await (await POST(jobReq(quizBody()))).json();
  await afterTasks[0]();
  const wrong = await jobRoute.GET(new Request('https://app.test/api/jobs/' + accepted.jobId, { headers: { 'x-job-token': 'b'.repeat(43) } }), { params: Promise.resolve({ id: accepted.jobId }) });
  assert.equal(wrong.status, 404);
  const none = await jobRoute.GET(new Request('https://app.test/api/jobs/' + accepted.jobId), { params: Promise.resolve({ id: accepted.jobId }) });
  assert.equal(none.status, 404);
  assert.equal((await none.json()).result, undefined);
});

test('작업이 실패하면 안전한 오류 문구로 error 상태가 남는다', async () => {
  queue.push(new Error('upstream secret details'));
  const accepted = await (await POST(jobReq(quizBody()))).json();
  await afterTasks[0]();
  assert.equal(store.get(accepted.jobId).status, 'error');
  const failed = await jobRoute.GET(new Request('https://app.test/api/jobs/' + accepted.jobId, { headers: { 'x-job-token': accepted.jobToken } }), { params: Promise.resolve({ id: accepted.jobId }) });
  const body = await failed.json();
  assert.equal(body.status, 'error');
  assert.doesNotMatch(body.error, /secret/);
});

test('ai_jobs 테이블이 없으면 200 동기 응답으로 자동 폴백한다', async () => {
  options.insertError = { code: '42P01', message: 'relation "public.ai_jobs" does not exist' };
  queue.push(model({ error: '', ...quiz() }), model({ ok: true, issues: [], verified_ids: [1, 2, 3] }));
  const response = await POST(jobReq(quizBody()));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.questions.length, 3);
  assert.equal(data.meta.verified, true);
  assert.equal(afterTasks.length, 0);
  assert.equal(row.daily_count,4);
});

test('스키마 캐시 오류(PGRST205)와 일반 저장 오류도 동기 처리로 폴백한다', async () => {
  for (const error of [{ code: 'PGRST205', message: "Could not find the table 'public.ai_jobs' in the schema cache" }, { code: '42501', message: 'permission denied for table ai_jobs' }, Object.assign(new Error('insert failed'), { code: 'XX000' })]) {
    options = { insertError: error };
    afterTasks = []; globalThis.__after = afterTasks;
    queue.push(model({ error: '', ...quiz() }), model({ ok: true, issues: [], verified_ids: [1, 2, 3] }));
    const response = await POST(jobReq(quizBody()));
    assert.equal(response.status, 200, String(error.code));
    assert.equal((await response.json()).questions.length, 3);
    assert.equal(afterTasks.length, 0);
  }
});

test('after() 를 쓸 수 없으면 작업을 error 로 닫고 동기 응답으로 폴백한다', async () => {
  globalThis.__after = () => { throw new Error('after() outside request scope'); };
  queue.push(model({ error: '', ...quiz() }), model({ ok: true, issues: [], verified_ids: [1, 2, 3] }));
  const response = await POST(jobReq(quizBody()));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).questions.length, 3);
  assert.equal(store.size, 1);
  assert.equal([...store.values()][0].status, 'error');
});

test('Job 처리를 요청하지 않은 예전 클라이언트는 테이블이 있어도 동기 결과를 받는다', async () => {
  queue.push(model({ error: '', ...quiz() }), model({ ok: true, issues: [], verified_ids: [1, 2, 3] }));
  const response = await POST(req(quizBody()));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).questions.length, 3);
  assert.equal(store.size, 0, '작업을 만들지 않는다');
  assert.equal(afterTasks.length, 0);
});

test('작업 대상이 아닌 요청은 예전처럼 동기로 답한다', async () => {
  queue.push(model({ result: '정답', score: 100, feedback: '맞습니다.' }));
  const response = await POST(req({ operation: 'grade', question: { question: '1+1?', answer: '2', explanation: '더하기' }, studentAnswer: '2' }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).result, '정답');
  assert.equal(store.size, 0);
  assert.equal(afterTasks.length, 0);
});

test('사진 채점 요청도 Job 으로 접수하고 결과를 저장한다', async () => {
  const image = { type: 'image/png', base64: 'iVBORw0KGgo=' };
  const item = { number: '1', pageIndex: 0, status: 'correct', studentAnswer: '②', correctAnswer: '②', explanation: '계산', confident: true, studentAnswerState: 'present', correctAnswerKnown: true, questionType: 'multiple_choice', numberBoxCertain: false, answerBoxCertain: false, correctChoiceCertain: false };
  queue.push(model({ results: [item] }));
  const accepted = await (await POST(jobReq({ operation: 'grade_photo_beta', images: [image], supplement: '' }))).json();
  assert.equal(accepted.kind, 'photo_grade');
  await afterTasks[0]();
  const saved = store.get(accepted.jobId);
  assert.equal(saved.status, 'done');
  assert.equal(saved.result.results.length, 1);
  assert.equal(saved.result.results[0].status, 'correct');
});

test('작업 조회는 GET 만 허용하고 설정이 없으면 503 이다', async () => {
  const post = await jobRoute.POST();
  assert.equal(post.status, 405);
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await jobRoute.GET(new Request('https://app.test/api/jobs/' + randomUUID(), { headers: { 'x-job-token': jobs.newJobToken() } }), { params: Promise.resolve({ id: randomUUID() }) });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, 'jobs_unavailable');
});

// ---- 클라이언트 저장·복원 ----
const clientStubURL = 'data:text/javascript;base64,' + Buffer.from('export const aiRequest=(body,signal,options)=>globalThis.__aiRequest(body,signal,options);').toString('base64');
const jobClientURL = 'data:text/javascript;base64,' + Buffer.from(fs.readFileSync(new URL('src/app/lib/job-client.js', root), 'utf8').replace("'./client'", JSON.stringify(clientStubURL))).toString('base64');
const jobClient = await import(jobClientURL);

function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: key => { map.delete(key); },
    clear: () => map.clear(),
    get size() { return map.size; },
  };
}
const uuid = () => randomUUID();
const pending = (id = uuid(), token = 'a'.repeat(43)) => ({ jobId: id, jobToken: token, status: 'pending' });

beforeEach(() => {
  globalThis.localStorage = memoryStorage();
  globalThis.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
});

test('작업 기록은 화면 키별로 저장하고 오래되거나 깨진 기록은 버린다', () => {
  const id = uuid(), token = 'c'.repeat(43);
  assert.equal(jobClient.saveActiveJob('quiz', { jobId: id, jobToken: token, startedAt: Date.now(), meta: { grade: '중2' } }), true);
  const stored = jobClient.readActiveJob('quiz');
  assert.equal(stored.jobId, id);
  assert.equal(stored.meta.grade, '중2');
  assert.equal(jobClient.readActiveJob('solver'), null);
  assert.equal(jobClient.saveActiveJob('nope', { jobId: id, jobToken: token }), false);
  assert.equal(jobClient.saveActiveJob('quiz', { jobId: 'bad', jobToken: token }), false);
  // 2시간이 지난 기록은 복원하지 않고 지운다.
  globalThis.localStorage.setItem('aiJob.v1.quiz', JSON.stringify({ jobId: id, jobToken: token, startedAt: Date.now() - 3 * 3600 * 1000, meta: {} }));
  assert.equal(jobClient.readActiveJob('quiz'), null);
  assert.equal(globalThis.localStorage.getItem('aiJob.v1.quiz'), null);
  globalThis.localStorage.setItem('aiJob.v1.quiz', '{broken');
  assert.equal(jobClient.readActiveJob('quiz'), null);
  jobClient.saveActiveJob('solver', { jobId: id, jobToken: token, startedAt: Date.now() });
  jobClient.clearActiveJob('solver');
  assert.equal(jobClient.readActiveJob('solver'), null);
});

test('사진 채점 사진은 결과를 그릴 수 있게 함께 보관하고 작은 값만 받는다', () => {
  const preview = 'data:image/jpeg;base64,' + 'a'.repeat(100);
  assert.equal(jobClient.saveJobPhoto('photo_grade', { preview, base64: 'aaa', type: 'image/jpeg' }), true);
  assert.equal(jobClient.readJobPhoto('photo_grade').preview, preview);
  assert.equal(jobClient.saveJobPhoto('photo_grade', { preview: 'https://evil.test/x.png' }), false);
  assert.equal(jobClient.saveJobPhoto('photo_grade', { preview: 'data:image/jpeg;base64,' + 'a'.repeat(1600001) }), false);
  jobClient.clearJobPhoto('photo_grade');
  assert.equal(jobClient.readJobPhoto('photo_grade'), null);
});

test('resumeJob 은 이미 끝난 작업의 결과를 즉시 복원하고 기록을 지운다', async () => {
  const id = uuid(), token = 'd'.repeat(43);
  jobClient.saveActiveJob('quiz', { jobId: id, jobToken: token, startedAt: Date.now(), meta: { grade: '중2' } });
  const seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push([url, init.headers['x-job-token']]);
    return Response.json({ status: 'done', kind: 'quiz', result: { questions: [1, 2, 3] } });
  };
  const out = await jobClient.resumeJob('quiz', {});
  assert.equal(out.status, 'done');
  assert.deepEqual(out.result, { questions: [1, 2, 3] });
  assert.equal(out.job.meta.grade, '중2');
  assert.deepEqual(seen, [['/api/jobs/' + id, token]]);
  assert.equal(jobClient.readActiveJob('quiz'), null);
});

test('resumeJob 은 진행 중이면 폴링으로 이어받고 완료되면 지운다', async () => {
  const id = uuid(), token = 'e'.repeat(43);
  jobClient.saveActiveJob('solver', { jobId: id, jobToken: token, startedAt: Date.now() });
  let count = 0;
  globalThis.fetch = async () => {
    count += 1;
    if (count < 3) return Response.json({ status: 'pending', kind: 'solve' });
    return Response.json({ status: 'done', kind: 'solve', result: { is_valid: true, answer: '2' } });
  };
  let announced = 0;
  const out = await jobClient.resumeJob('solver', { onPending: () => { announced += 1; }, intervalMs: 5 });
  assert.equal(out.status, 'done');
  assert.equal(out.result.answer, '2');
  assert.equal(count, 3);
  assert.equal(announced, 1);
  assert.equal(jobClient.readActiveJob('solver'), null);
});

test('resumeJob 은 실패한 작업의 오류를 전하고 작업 대기 기록을 남기지 않는다', async () => {
  const id = uuid(), token = 'f'.repeat(43);
  jobClient.saveActiveJob('photo_grade', { jobId: id, jobToken: token, startedAt: Date.now() });
  globalThis.fetch = async () => Response.json({ status: 'error', kind: 'photo_grade', error: '채점 결과 형식을 확인하지 못했습니다.' });
  const out = await jobClient.resumeJob('photo_grade', {});
  assert.equal(out.status, 'error');
  assert.match(out.error, /형식을 확인하지 못했습니다/);
  assert.equal(jobClient.readActiveJob('photo_grade'), null);
});

test('기록이 없으면 아무 요청도 하지 않는다', async () => {
  let called = 0;
  globalThis.fetch = async () => { called += 1; return Response.json({ status: 'pending' }); };
  assert.equal(await jobClient.resumeJob('quiz', {}), null);
  assert.equal(called, 0);
});

test('jobId 를 찾지 못한 응답(404)은 복원을 포기하고 기록을 지운다', async () => {
  const id = uuid(), token = 'g'.repeat(43);
  jobClient.saveActiveJob('quiz', { jobId: id, jobToken: token, startedAt: Date.now() });
  globalThis.fetch = async () => Response.json({ error: '작업을 찾을 수 없습니다.' }, { status: 404 });
  const out = await jobClient.resumeJob('quiz', {});
  assert.equal(out.status, 'error');
  assert.match(out.error, /찾지 못했/);
  assert.equal(jobClient.readActiveJob('quiz'), null);
});

test('requestWithJob 은 202 를 받으면 저장하고 완료 결과를 돌려준다', async () => {
  const id = uuid(), token = 'h'.repeat(43);
  let posted = 0;
  globalThis.__aiRequest = async (body, signal, options) => {
    assert.equal(options.jobMode, true);
    posted += 1;
    return { __job: { jobId: id, jobToken: token, kind: 'quiz' } };
  };
  let polls = 0;
  globalThis.fetch = async url => {
    assert.equal(url, '/api/jobs/' + id);
    polls += 1;
    if (polls === 1) {
      assert.ok(jobClient.readActiveJob('quiz'), '폴링하는 동안 작업 기록이 남아 있어야 한다');
      return Response.json({ status: 'pending' });
    }
    return Response.json({ status: 'done', result: { questions: [1] } });
  };
  const out = await jobClient.requestWithJob('quiz', { operation: 'quiz' }, { meta: { grade: '중2' }, intervalMs: 5 });
  assert.equal(out.mode, 'job');
  assert.deepEqual(out.data, { questions: [1] });
  assert.equal(posted, 1);
  assert.equal(jobClient.readActiveJob('quiz'), null);
});

test('requestWithJob 은 동기 응답이면 그대로 돌려주고 기록을 만들지 않는다', async () => {
  globalThis.__aiRequest = async () => ({ questions: [1, 2, 3] });
  const out = await jobClient.requestWithJob('quiz', { operation: 'quiz' });
  assert.equal(out.mode, 'sync');
  assert.equal(out.data.questions.length, 3);
  assert.equal(globalThis.localStorage.size, 0);
});

test('폴링 도중 취소하면 AbortError 로 끝나고 작업 기록은 남는다', async () => {
  const id = uuid(), token = 'i'.repeat(43);
  globalThis.__aiRequest = async () => ({ __job: { jobId: id, jobToken: token, kind: 'solve' } });
  globalThis.fetch = async (url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
  });
  const controller = new AbortController();
  const promise = jobClient.requestWithJob('solver', { operation: 'solve' }, { signal: controller.signal, intervalMs: 5 });
  await new Promise(resolve => setTimeout(resolve, 30));
  controller.abort();
  await assert.rejects(promise, error => error.name === 'AbortError');
  assert.ok(jobClient.readActiveJob('solver'), '나중에 이어받을 수 있도록 기록은 남는다');
});

test('checkJob 은 연결 실패를 진행 중으로 보고 폴링을 계속할 수 있게 한다', async () => {
  globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
  const state = await jobClient.checkJob({ jobId: uuid(), jobToken: 'j'.repeat(43) }, {});
  assert.equal(state.status, 'pending');
  assert.equal(state.offline, true);
});

test('화면 복귀 이벤트는 visible 일 때만 콜백을 부른다', () => {
  let handler = null;
  globalThis.document = { visibilityState: 'hidden', addEventListener: (name, fn) => { if (name === 'visibilitychange') handler = fn; }, removeEventListener() {} };
  let called = 0;
  const off = jobClient.onJobVisible(() => { called += 1; });
  handler();
  assert.equal(called, 0);
  globalThis.document.visibilityState = 'visible';
  handler();
  assert.equal(called, 1);
  off();
});

test('requestWithJob 은 서버가 작업 실패를 알리면 기다리지 않고 그 오류 문구를 바로 던진다', async () => {
  const id = uuid(), token = 'j'.repeat(43);
  globalThis.__aiRequest = async () => ({ __job: { jobId: id, jobToken: token, kind: 'quiz' } });
  let polls = 0;
  globalThis.fetch = async () => { polls += 1; return Response.json({ status: 'error', kind: 'quiz', error: '자료가 부족하거나 모호하여 출제하지 않았습니다.' }); };
  await assert.rejects(() => jobClient.requestWithJob('quiz', { operation: 'quiz' }, { intervalMs: 5 }), /자료가 부족하거나 모호/);
  assert.equal(polls, 1);
  assert.equal(jobClient.readActiveJob('quiz'), null);
});
