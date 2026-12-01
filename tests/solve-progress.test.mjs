import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const jobsCode = read('src/app/lib/ai-jobs.js');
const jobs = await import('data:text/javascript;base64,' + Buffer.from(jobsCode).toString('base64'));
const hintsCode = read('src/app/lib/hints.js');
const hints = await import('data:text/javascript;base64,' + Buffer.from(hintsCode).toString('base64'));
const route = read('src/app/api/generate/route.js');
const jobsRoute = read('src/app/api/jobs/[id]/route.js');
const client = read('src/app/lib/job-client.js');
const solver = read('src/app/ProblemSolver.js');

const ID = '123e4567-e89b-42d3-a456-426614174000';

// 가짜 DB: update 호출을 기록하고, select는 준비한 행을 돌려준다.
function fakeDb(row) {
  const calls = [];
  const db = {
    calls,
    from: table => ({
      update: values => ({ eq: (c1, v1) => ({ eq: async (c2, v2) => { calls.push({ table, values, filters: [[c1, v1], [c2, v2]] }); return { error: null }; } }) }),
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }),
    }),
  };
  return db;
}

test('진행 중 답변은 pending 작업에만 기록하고 길이를 제한한다', async () => {
  const db = fakeDb(null);
  assert.equal(await jobs.progressJob(db, ID, '풀이 일부'), true);
  assert.deepEqual(db.calls[0].values, { result: { partial: '풀이 일부' } });
  assert.deepEqual(db.calls[0].filters, [['id', ID], ['status', 'pending']]);
  await jobs.progressJob(db, ID, '가'.repeat(jobs.MAX_PARTIAL + 500));
  assert.equal(db.calls[1].values.result.partial.length, jobs.MAX_PARTIAL);
  assert.equal(await jobs.progressJob(db, 'bad-id', 'x'), false);
  assert.equal(await jobs.progressJob(db, ID, ''), false);
  assert.equal(await jobs.progressJob(null, ID, 'x'), false);
});

test('작업 조회는 진행 중이면 지금까지의 답변을, 끝나면 최종 결과를 돌려준다', async () => {
  const token = jobs.newJobToken();
  const base = { token_hash: jobs.hashJobToken(token), kind: 'solve', created_at: '2026-12-01T00:00:00Z' };
  const pending = await jobs.loadJob(fakeDb({ ...base, status: 'pending', result: { partial: '지금까지' }, error_message: null }), ID, token);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.partial, '지금까지');
  const empty = await jobs.loadJob(fakeDb({ ...base, status: 'pending', result: null, error_message: null }), ID, token);
  assert.equal(empty.partial, '');
  const done = await jobs.loadJob(fakeDb({ ...base, status: 'done', result: { response: '최종' }, error_message: null }), ID, token);
  assert.equal(done.status, 'done');
  assert.deepEqual(done.result, { response: '최종' });
  assert.equal('partial' in done, false);
  const wrong = await jobs.loadJob(fakeDb({ ...base, status: 'pending', result: { partial: '비밀' }, error_message: null }), ID, jobs.newJobToken());
  assert.equal(wrong.status, 'not_found');
});

test('사진 풀이 작업만 스트리밍으로 돌려 진행 답변을 약 1초 간격으로 기록한다', () => {
  assert.match(route, /async function runOperation\(operation,payload,controller,start,hooks=\{\}\)/);
  assert.match(route, /if\(hooks\.onPartial&&operation==='photo_chat_solve'\)/);
  assert.match(route, /askTextStreamAI\(\{\.\.\.args,onTextChunk:delta=>\{acc\+=delta;hooks\.onPartial\(acc\);\}\}\)/);
  assert.match(route, /now-lastSent<900/);
  assert.match(route, /await chain;\s*await finishJob\(db,job\.id,result\)/);
  assert.match(jobsRoute, /\.\.\.\(job\.partial \? \{ partial: job\.partial \} : \{\}\)/);
});

test('화면은 진행 중 답변을 받아 보여 주고 끝나면 지운다', () => {
  assert.match(client, /if \(state\.partial\) onProgress\?\.\(state\.partial\);/);
  assert.match(client, /pollJob\(job, \{ signal, intervalMs, onProgress \}\)/);
  assert.match(solver, /intervalMs:1000,onProgress:t=>/);
  assert.match(solver, /success\(out\.data\);setDraft\(null\);stream\.current=null/);
});

test('사진 풀이 기본은 간단히, 자세히를 고르면 지시를 붙이지 않는다', () => {
  assert.match(solver, /\[brief,setBrief\]=useState\(true\)/);
  assert.match(solver, /photo&&!hintOnly\?\{\.\.\.plain,supplement:solveSupplement\(text,\{brief\}\)\}:plain/);
  const short = hints.briefSupplement('1~3번만');
  assert.ok(short.startsWith('1~3번만\n\n'));
  assert.ok(short.endsWith(hints.BRIEF_INSTRUCTION));
  assert.ok(hints.briefSupplement('가'.repeat(9000)).length <= 5000);
  assert.equal(hints.briefSupplement('').trim(), hints.BRIEF_INSTRUCTION);
});
