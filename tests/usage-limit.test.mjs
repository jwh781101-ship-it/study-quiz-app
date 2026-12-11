import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const toDataURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');

const serverCode = read('src/app/lib/ai-server.js').replace(/^import[^\n]+\n/, 'const createClient=(...a)=>globalThis.__client(...a);\n');
const server = await import(toDataURL(serverCode));
const usageClientCode = read('src/app/lib/usage-client.js').replace("import { supabase } from '../supabase';", 'const supabase = { auth: { getSession: async () => ({ data: { session: null } }) } };');
const usageClient = await import(toDataURL(usageClientCode));

const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
let row;
beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only';
  row = { daily_count: 0, last_used_date: today() };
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
            if ((expected.daily_count ?? null) !== (row.daily_count ?? null) || (expected.last_used_date ?? null) !== (row.last_used_date ?? null)) return { data: [] };
            row = { ...row, ...values };
            return { data: [{}] };
          },
        };
      },
    }),
  });
});

const guest = () => new Request('https://app.test/api/generate', { method: 'POST' });
const member = () => new Request('https://app.test/api/generate', { method: 'POST', headers: { authorization: 'Bearer token-1' } });

// 무료 등급은 비로그인·로그인 모두 하루 5크레딧이다(대표님 확정 기준: 하루 텍스트 5회).
test('비로그인과 로그인 모두 하루 5크레딧이 한도다', async () => {
  assert.equal((await server.usage(guest())).total, 5);
  assert.equal((await server.usage(member())).total, 5);
});

test('비로그인 체험은 5크레딧을 쓰면 6번째 요청이 로그인·이용권 안내와 함께 막힌다', async () => {
  for (let i = 0; i < 5; i++) await server.usage(guest(), true);
  assert.equal(row.daily_count, 20);
  await assert.rejects(() => server.usage(guest(), true), error => {
    assert.equal(error.status, 429);
    assert.match(error.message, /5크레딧/);
    assert.match(error.message, /로그인/);
    assert.match(error.message, /이용권/);
    assert.equal(error.upgrade.reason, 'credits');
    assert.equal(error.upgrade.passAvailable, true);
    return true;
  });
  assert.equal(row.daily_count, 20);
});

test('로그인 회원도 5크레딧을 쓰면 내일 다시 채워진다고 안내한다', async () => {
  for (let i = 0; i < 5; i++) await server.usage(member(), true);
  await assert.rejects(() => server.usage(member(), true), error => error.status === 429 && /5크레딧/.test(error.message) && /이용권/.test(error.message) && /내일/.test(error.message));
});

// 사진 채점 1회는 3크레딧(12포인트)이고, 무료 등급은 사진 요청을 하루 1회까지만 받는다.
test('사진 요청은 3크레딧으로 기록하고 하루 1회 상한을 따로 지킨다', async () => {
  await server.usage(member(), true, server.operationPoints('grade_photo_beta'));
  assert.equal(row.daily_count, 12);
  await assert.rejects(() => server.usage(member(), true, server.operationPoints('grade_photo_beta')), error => {
    assert.equal(error.status, 429);
    assert.equal(error.upgrade.reason, 'photo');
    assert.match(error.message, /사진 채점·사진 출제는 1회/);
    return true;
  });
  assert.equal(row.daily_count, 12);
  // 사진이 아닌 텍스트 요청은 남은 크레딧 안에서 계속된다.
  await server.usage(member(), true);
  assert.equal(row.daily_count, 16);
});

test('주관식 채점은 4분의 1크레딧으로 세어 세트 하나를 만들고 채점까지 마칠 수 있다', async () => {
  await server.usage(member(), true);
  for (let i = 0; i < 3; i++) await server.usage(member(), true, server.operationPoints('grade'));
  assert.equal(row.daily_count, 7);
  assert.equal((await server.usage(member())).remaining, 3);
});

test('남은 크레딧이 1회보다 적으면 새 문제 만들기는 막히고 채점은 계속된다', async () => {
  row.daily_count = 17;
  await assert.rejects(() => server.usage(member(), true), error => error.status === 429);
  await server.usage(member(), true, 1);
  assert.equal(row.daily_count, 18);
  assert.equal((await server.usage(member())).remaining, 0);
});

test('날짜가 바뀌면 사용량이 0에서 다시 시작한다', async () => {
  row = { daily_count: 20, last_used_date: '2000-01-01' };
  assert.equal((await server.usage(guest())).remaining, 5);
  await server.usage(guest(), true);
  assert.equal(row.daily_count, 4);
});

test('동시에 요청해도 한도를 넘지 않는다', async () => {
  row.daily_count = 8;
  const outcomes = await Promise.allSettled(Array.from({ length: 6 }, () => server.usage(guest(), true)));
  assert.equal(outcomes.filter(item => item.status === 'fulfilled').length, 3);
  assert.equal(row.daily_count, 20);
});

test('화면용 남은 크레딧 문구', () => {
  assert.equal(usageClient.usageText(usageClient.describeUsage({ plan: 'guest', total: 5, remaining: 3 })), '체험 AI 3/5크레딧');
  assert.equal(usageClient.usageText(usageClient.describeUsage({ plan: 'free', total: 5, remaining: 2 })), '오늘 AI 2/5크레딧');
  assert.equal(usageClient.usageText(usageClient.describeUsage({ plan: 'free', total: 5, remaining: 0 })), '오늘 AI 오늘 한도 도달');
  assert.equal(usageClient.usageText(usageClient.describeUsage({ plan: 'premium', total: 80, remaining: 62, expiresAt: '2027-01-10T00:00:00Z' })), '이용권 62크레딧');
  assert.equal(usageClient.describeUsage({ plan: 'free' }), null);
  assert.equal(usageClient.describeUsage({ plan: 'free', total: 5, remaining: 99 }).remaining, 5);
  const photo = usageClient.describeUsage({ plan: 'free', total: 5, remaining: 3, photo: { used: 1, limit: 1, remaining: 0 } });
  assert.equal(photo.photoExhausted, true);
});

test('사진·주관식·글 읽기 요청의 크레딧 가중치를 서버에서 정한다', async () => {
  assert.equal(server.operationPoints('quiz'), 4);
  assert.equal(server.operationPoints('solve'), 4);
  assert.equal(server.operationPoints('extract'), 4);
  assert.equal(server.operationPoints('locate'), 4);
  assert.equal(server.operationPoints('grade'), 1);
  assert.equal(server.operationPoints('grade_photo_beta'), 12);
  assert.equal(server.operationPoints('solve_photos'), 12);
  assert.equal(server.operationPoints('quiz_photos'), 12);
  assert.equal(server.operationPoints('photo_chat_solve'), 12);
  assert.equal(server.operationPoints('unknown-operation'), 4);
  assert.match(read('src/app/api/generate/route.js'), /usage\(request,true,operationPoints\(operation\)\)/);
  assert.match(read('src/app/api/english/route.js'), /usage\(request,true\)/);
});

test('남은 크레딧은 홈·출제·풀이·사진 채점·영어·설정 화면에 보인다', () => {
  assert.match(read('src/app/page.js'), /<div style=\{\{margin:'-6px 0 14px'\}\}><UsageBadge\/><\/div>/);
  assert.match(read('src/app/page.js'), /<UsageDetail\/>/);
  assert.match(read('src/app/ProblemSolver.js'), /<UsageBadge\/>/);
  assert.match(read('src/app/PhotoGrader.js'), /<UsageBadge\/>/);
  assert.match(read('src/app/english.js'), /<UsageBadge /);
  assert.match(read('src/app/lib/client.js'), /dispatchEvent\(new Event\('ai-usage-changed'\)\)/);
});

test('사진 채점에서 베타 표시를 없앴다', () => {
  assert.doesNotMatch(read('src/app/PhotoGrader.js'), /<small>베타<\/small>/);
  assert.doesNotMatch(read('src/app/page.js'), /사진 채점 · 베타/);
  assert.doesNotMatch(read('src/app/terms/page.js'), /채점\(베타\)/);
});

test('마스터 등급 계정은 크레딧 제한 없이 쓰고 화면에는 무제한으로 보인다', async () => {
  row = { daily_count: 4000, last_used_date: today(), plan: 'master' };
  const info = await server.usage(member());
  assert.equal(info.plan, 'master');
  assert.equal(info.unlimited, true);
  assert.equal(info.total, null);
  assert.equal(info.canUse, true);
  await server.usage(member(), true);
  await server.usage(member(), true, 1);
  assert.equal(row.daily_count, 4005);
  assert.equal(usageClient.usageText(usageClient.describeUsage(JSON.parse(JSON.stringify(info)))), '마스터 AI 무제한');
});

test('일반 계정이 plan 값을 마스터로 바꿀 수 없다(등급은 서버 DB 값만 쓴다)', () => {
  const source = read('src/app/lib/ai-server.js');
  assert.doesNotMatch(source, /body\.plan|request\.headers\.get\('x-plan/);
  assert.match(source, /row\?\.plan&&Object\.hasOwn\(LIMITS,row\.plan\)/);
});

test('master_emails 에 있는 확인된 이메일은 마스터로 본다', async () => {
  const base = globalThis.__client;
  const memberWithEmail = (email, confirmed = '2026-01-01T00:00:00Z') => {
    globalThis.__client = () => {
      const client = base();
      client.auth.getUser = async () => ({ data: { user: { id: 'u-1', email, email_confirmed_at: confirmed } } });
      const from = client.from;
      client.from = table => (table === 'master_emails'
        ? { select() { return this; }, eq(_column, value) { this.value = value; return this; }, async maybeSingle() { return { data: this.value === 'suyeon120424@gmail.com' ? { email: this.value } : null, error: null }; } }
        : from(table));
      return client;
    };
    return new Request('https://app.test/api/generate', { method: 'POST', headers: { authorization: 'Bearer token-2' } });
  };
  const daughter = await server.usage(memberWithEmail('Suyeon120424@Gmail.com'));
  assert.equal(daughter.plan, 'master');
  assert.equal(daughter.unlimited, true);
  row.daily_count = 5000;
  await server.usage(memberWithEmail('suyeon120424@gmail.com'), true);
  const other = await server.usage(memberWithEmail('other@gmail.com'));
  assert.equal(other.plan, 'free');
  const unconfirmed = await server.usage(memberWithEmail('suyeon120424@gmail.com', null));
  assert.equal(unconfirmed.plan, 'free');
  const synthetic = await server.usage(memberWithEmail('suyeon120424@id.aistudy.invalid'));
  assert.equal(synthetic.plan, 'free');
});

test('master_emails 표가 없거나 오류가 나도 일반 등급으로 계속된다', async () => {
  const base = globalThis.__client;
  globalThis.__client = () => {
    const client = base();
    client.auth.getUser = async () => ({ data: { user: { id: 'u-1', email: 'suyeon120424@gmail.com', email_confirmed_at: '2026-01-01T00:00:00Z' } } });
    const from = client.from;
    client.from = table => (table === 'master_emails' ? { select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: null, error: { code: '42P01' } }) } : from(table));
    return client;
  };
  const info = await server.usage(new Request('https://app.test/api/generate', { method: 'POST', headers: { authorization: 'Bearer token-3' } }));
  assert.equal(info.plan, 'free');
});
