import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const toDataURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');

const serverCode = read('src/app/lib/ai-server.js').replace(/^import[^\n]+\n/, 'const createClient=(...a)=>globalThis.__client(...a);\n');
const server = await import(toDataURL(serverCode));
const purchase = await import(toDataURL(read('src/app/lib/purchase.js')));

const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const future = () => new Date(Date.now() + 30 * 86400000).toISOString();
const past = () => new Date(Date.now() - 86400000).toISOString();

// profiles 한 행 + entitlements 여러 행을 흉내 내는 아주 작은 PostgREST. eq·is·gt·order·limit·update(CAS) 만 지원한다.
let profile, entitlements, tables;
function matches(row, filters) {
  return filters.every(([key, value, op]) => {
    const current = row[key] ?? null;
    if (op === 'gt') return current !== null && current > value;
    return current === value;
  });
}
function makeClient() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'u-1', email: 'student@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' } } }) },
    from(table) {
      const state = { table, filters: [], values: null, mode: 'select', inserted: null };
      const rows = () => (table === 'profiles' ? (profile ? [profile] : []) : table === 'entitlements' ? entitlements : []);
      const apply = () => {
        const hit = rows().filter(row => matches(row, state.filters));
        if (state.mode === 'update') {
          for (const row of hit) Object.assign(row, state.values);
          return hit;
        }
        return hit.slice(0, state.limitN || hit.length);
      };
      const api = {
        select() { if (state.mode !== 'update') state.mode = 'select'; return state.mode === 'update' ? Promise.resolve({ data: apply().map(() => ({ id: 1 })), error: null }) : api; },
        eq(key, value) { state.filters.push([key, value]); return api; },
        is(key, value) { state.filters.push([key, value]); return api; },
        gt(key, value) { state.filters.push([key, value, 'gt']); return api; },
        order() { return api; },
        limit(n) { state.limitN = n; return api; },
        maybeSingle: async () => ({ data: apply()[0] || null, error: null }),
        update(values) { state.mode = 'update'; state.values = values; return api; },
        insert(values) { state.inserted = values; if (table === 'entitlements') entitlements.push({ id: 'new-' + entitlements.length, status: 'active', ...values }); return { select: async () => ({ data: [state.inserted], error: null }) }; },
        then(resolve, reject) { return Promise.resolve({ data: apply(), error: null }).then(resolve, reject); },
      };
      return api;
    },
  };
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only';
  profile = { id: 'u-1', plan: 'free', daily_count: 0, last_used_date: today(), photo_daily_count: 0, photo_last_used_date: null };
  entitlements = [];
  tables = {};
  globalThis.__client = makeClient;
});
const request = () => new Request('https://app.test/api/generate', { method: 'POST', headers: { authorization: 'Bearer token-1' } });

test('이용권 상품은 확정된 가격과 크레딧을 쓴다', () => {
  assert.deepEqual(server.PASS_PRODUCTS.aitestu_pass_7d, { days: 7, credits: 40, price: 2900, label: '7일 이용권' });
  assert.deepEqual(server.PASS_PRODUCTS.aitestu_pass_30d, { days: 30, credits: 80, price: 5900, label: '30일 이용권' });
  assert.deepEqual(server.PASS_PRODUCTS.aitestu_pass_90d, { days: 90, credits: 240, price: 14900, label: '90일 이용권(월 80크레딧)' });
  assert.deepEqual(server.FREE_LIMITS, { guest: { credits: 5, photo: 1 }, free: { credits: 5, photo: 1 } });
  assert.deepEqual(server.PASS_LIMITS, { credits: 20, photo: 5 });
});

test('살아 있는 이용권이 있으면 등급 값과 상관없이 premium 으로 판정하고 잔액을 크레딧으로 보여 준다', async () => {
  // 결제 적립이 이용권 행만 만들고 profiles.plan 은 free 로 남아 있어도 바로 쓰여야 한다.
  profile.plan = 'free';
  entitlements = [{ id: 'e-1', user_id: 'u-1', status: 'active', credits_remaining: 80 * 4, expires_at: future() }];
  const info = await server.usage(request());
  assert.equal(info.plan, 'premium');
  assert.equal(info.period, 'pass');
  assert.equal(info.total, 80);
  assert.equal(info.remaining, 20, '하루 안전 상한 20크레딧까지만 지금 쓸 수 있다');
  assert.equal(info.expiresAt, entitlements[0].expires_at);
  assert.equal(info.photo.limit, 5);
});

test('이용권 요청은 잔액과 하루 사용량을 함께 차감하고, 실패하면 둘 다 되돌린다', async () => {
  profile.plan = 'premium';
  entitlements = [{ id: 'e-1', user_id: 'u-1', status: 'active', credits_remaining: 80 * 4, expires_at: future() }];
  const reserved = await server.usage(request(), true, server.operationPoints('quiz'));
  assert.equal(entitlements[0].credits_remaining, 80 * 4 - 4);
  assert.equal(profile.daily_count, 4);
  await server.refundUsage(reserved.ticket);
  assert.equal(entitlements[0].credits_remaining, 80 * 4);
  assert.equal(profile.daily_count, 0);
});

test('이용권 사진 요청은 3크레딧을 쓰고 하루 5회 상한을 지킨다', async () => {
  profile.plan = 'premium';
  entitlements = [{ id: 'e-1', user_id: 'u-1', status: 'active', credits_remaining: 80 * 4, expires_at: future() }];
  for (let i = 0; i < 5; i++) {
    await server.usage(request(), true, server.operationPoints('grade_photo_beta'));
    profile.last_used_date = today();
  }
  assert.equal(entitlements[0].credits_remaining, 320 - 60);
  await assert.rejects(() => server.usage(request(), true, server.operationPoints('grade_photo_beta')), error => error.status === 429 && error.upgrade.reason === 'photo');
});

test('이용권 잔액이 모자라면 충전 안내와 함께 막는다', async () => {
  profile.plan = 'premium';
  entitlements = [{ id: 'e-1', user_id: 'u-1', status: 'active', credits_remaining: 4, expires_at: future() }];
  await assert.rejects(() => server.usage(request(), true, server.operationPoints('grade_photo_beta')), error => error.status === 429 && error.upgrade.reason === 'balance');
  await assert.rejects(() => server.usage(request(), true, server.operationPoints('grade_photo_beta')), error => error.status === 429);
  const info = await server.usage(request());
  assert.equal(info.remaining, 1);
  entitlements[0].credits_remaining = 2;
  await assert.rejects(() => server.usage(request(), true, server.operationPoints('quiz')), error => error.status === 429 && error.upgrade.reason === 'balance');
});

test('이용권 하루 상한에 닿으면 내일 다시 쓰라고 안내한다', async () => {
  profile.plan = 'premium';
  entitlements = [{ id: 'e-1', user_id: 'u-1', status: 'active', credits_remaining: 320, expires_at: future() }];
  profile.daily_count = 77;
  profile.last_used_date = today();
  await assert.rejects(() => server.usage(request(), true, server.operationPoints('quiz')), error => {
    assert.equal(error.status, 429);
    assert.match(error.message, /이용권 사용 상한\(20크레딧\)/);
    assert.doesNotMatch(error.message, /이용권을 등록하면/);
    return true;
  });
});

test('만료된 이용권은 무료 한도로 돌아간다', async () => {
  profile.plan = 'premium';
  entitlements = [{ id: 'e-1', user_id: 'u-1', status: 'active', credits_remaining: 320, expires_at: past() }];
  const info = await server.usage(request());
  assert.equal(info.plan, 'free');
  assert.equal(info.total, 5);
});

test('이용권 표가 없어도 무료 한도로 계속 동작한다', async () => {
  profile.plan = 'premium';
  const original = globalThis.__client;
  globalThis.__client = () => {
    const client = original();
    const from = client.from;
    client.from = table => (table === 'entitlements' ? { select() { return this; }, eq() { return this; }, gt() { return this; }, order() { return this; }, limit() { return this; }, maybeSingle: async () => ({ data: null, error: { code: '42P01' } }) } : from(table));
    return client;
  };
  const info = await server.usage(request());
  assert.equal(info.plan, 'free');
  assert.equal(info.total, 5);
});

// ---- 구매 전 가드 (복구 수단·보호자 동의·결제 연결) ----
test('결제 전 가드는 복구 수단·보호자 동의·결제 연결을 모두 확인한다', () => {
  const blockers = purchase.purchaseBlockers({ email: 'kim@id.aistudy.invalid', isIdAccount: true });
  assert.deepEqual(blockers, ['recovery', 'billing']);
  assert.deepEqual(purchase.purchaseBlockers({ email: 'kim@id.aistudy.invalid', isIdAccount: true, recoveryEmail: 'mom@example.com', billingReady: true }), []);
  assert.deepEqual(purchase.purchaseBlockers({ email: 'kim@gmail.com', billingReady: true }), []);
  assert.deepEqual(purchase.purchaseBlockers({ email: 'kim@id.aistudy.invalid', isIdAccount: true, providers: ['google'], billingReady: true }), []);
  assert.deepEqual(purchase.purchaseBlockers({ email: 'kim@gmail.com', under14: true, billingReady: true }), ['guardian']);
  assert.deepEqual(purchase.purchaseBlockers({ email: 'kim@gmail.com', under14: true, guardianConsent: true, billingReady: true }), []);
  assert.equal(purchase.purchaseReady({ email: 'kim@gmail.com', billingReady: true }), true);
  assert.equal(purchase.PURCHASE_BLOCKER_TEXT.recovery.length > 0, true);
});

test('만 14세 미만 판정은 생일 전날까지 미만으로 본다', () => {
  const now = new Date('2026-12-11T00:00:00Z');
  assert.equal(purchase.isUnder14('2013-06-01', now), true);
  assert.equal(purchase.isUnder14('2012-12-12', now), true);
  assert.equal(purchase.isUnder14('2012-12-10', now), false);
  assert.equal(purchase.isUnder14('', now), null);
  assert.equal(purchase.isUnder14('2012-02-30', now), null);
});

// ---- 테스트·API 연결 ----
test('가입 API 는 복구용 이메일과 보호자 동의를 받아 기록하고, 동의 없는 미만 가입을 거절한다', () => {
  const route = read('src/app/api/auth/signup/route.js');
  assert.match(route, /recoveryEmail/);
  assert.match(route, /guardianConsent/);
  assert.match(route, /만 14세 미만은 보호자\(법정대리인\) 동의가 있어야 가입할 수 있어요/);
  assert.match(route, /recovery_email: recoveryEmail/);
  assert.match(route, /item: 'guardian_under14'/);
  assert.match(route, /CONSENT_VERSION/);
  const panel = read('src/app/LoginPanel.js');
  assert.match(panel, /복구용 이메일/);
  assert.match(panel, /만 14세 미만/);
  assert.match(panel, /guardianConsent: guardian/);
});

test('약관·개인정보 방침은 이용권·환불·14세 미만 동의·사업자 정보를 담는다', () => {
  const terms = read('src/app/terms/page.js');
  const privacy = read('src/app/privacy/page.js');
  for (const text of ['2,900원', '5,900원', '14,900원', '40크레딧', '80크레딧', '240크레딧', '7일 이내', '414-05-69130', '통신판매업 신고번호', '법정대리인']) {
    assert.ok(terms.includes(text), '이용약관에 ' + text + ' 가 있어야 한다');
  }
  for (const text of ['414-05-69130', '통신판매업 신고번호', '복구용 이메일', '법정대리인', '5년', '부모 리포트', 'sha256']) {
    assert.ok(privacy.includes(text), '개인정보처리방침에 ' + text + ' 가 있어야 한다');
  }
  assert.match(read('src/app/legal-layout.js'), /414-05-69130/);
});
