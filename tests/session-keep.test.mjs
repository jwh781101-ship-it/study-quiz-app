import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const source = read('src/app/lib/session-keep.js');

let instance = 0;
// 모듈 안에 "마지막으로 보관한 열쇠" 같은 상태가 있으므로 테스트마다 새 인스턴스를 만든다.
const fresh = () => import('data:text/javascript;base64,' + Buffer.from(source + '\n// instance ' + (++instance)).toString('base64'));

const tick = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));

function mockSessionStorage() {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
}

function mockFetch(handler) {
  const log = [];
  globalThis.fetch = async (url, init = {}) => { log.push([url, init]); return handler(url, init, log.length); };
  return log;
}

const okSave = async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) });
const restoredFrom = session => async () => ({ ok: true, status: 200, json: async () => ({ session }) });
const noCookie = async () => ({ ok: true, status: 200, json: async () => ({ session: null }) });

function fakeSupabase(initial = null) {
  const listeners = [];
  const calls = [];
  const box = { current: initial };
  return {
    listeners,
    calls,
    box,
    auth: {
      getSession: async () => ({ data: { session: box.current } }),
      setSession: async s => { calls.push(['setSession', s]); box.current = { ...s, user: { id: 'u1' } }; return { data: { session: box.current }, error: null }; },
      onAuthStateChange: cb => { listeners.push(cb); return { data: { subscription: { unsubscribe() {} } } }; },
    },
    fire(event, session) { box.current = session; listeners.forEach(cb => cb(event, session)); },
  };
}

function mockDom() {
  const listeners = new Map();
  const add = key => (type, fn) => { const list = listeners.get(key + type) || []; list.push(fn); listeners.set(key + type, list); };
  const remove = key => (type, fn) => { const list = listeners.get(key + type) || []; const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); };
  globalThis.document = { visibilityState: 'visible', addEventListener: add('d:'), removeEventListener: remove('d:') };
  globalThis.window = { addEventListener: add('w:'), removeEventListener: remove('w:') };
  return { fire: (type, evt) => (listeners.get('d:' + type) || listeners.get('w:' + type) || []).forEach(fn => fn(evt)) };
}

// ── 복구 흐름 ────────────────────────────────────────────────────────────────

test('기기에 로그인이 남아 있으면 서버에 묻지 않고 그대로 쓰되, 서버 쿠키는 최신 열쇠로 다시 맞춘다', async () => {
  mockSessionStorage();
  const keep = await fresh();
  const log = mockFetch(okSave);
  const s = { access_token: 'a', refresh_token: 'r', user: { id: 'u0' } };
  assert.equal(await keep.restoreSession(fakeSupabase(s)), s);
  const restoreCalls = log.filter(([, init]) => JSON.parse(init.body || '{}').action === 'restore');
  assert.equal(restoreCalls.length, 0, '기기에 있으면 쿠키 복구 요청을 보내지 않는다');
  await tick();
  const saves = log.filter(([, init]) => JSON.parse(init.body || '{}').action === 'save');
  assert.equal(saves.length, 1, '다음 실행 때 쓸 쿠키를 지금 열쇠로 맞춰 둔다');
  assert.equal(JSON.parse(saves[0][1].body).refresh_token, 'r');
  assert.equal(saves[0][1].headers.Authorization, 'Bearer a');
});

test('기기 저장소가 비었으면 서버 쿠키로 로그인을 복구한다', async () => {
  mockSessionStorage();
  const keep = await fresh();
  const log = mockFetch(restoredFrom({ access_token: 'a2', refresh_token: 'r2' }));
  const sb = fakeSupabase(null);
  const out = await keep.restoreSession(sb);
  assert.equal(out.user.id, 'u1');
  assert.deepEqual(sb.calls[0], ['setSession', { access_token: 'a2', refresh_token: 'r2' }]);
  assert.equal(log[0][0], '/api/session');
  assert.equal(JSON.parse(log[0][1].body).action, 'restore');
  assert.equal(log[0][1].credentials, 'same-origin');
  await tick();
  // 서버가 이미 새 열쇠로 쿠키를 바꿔 두었으므로 같은 열쇠를 다시 보내지 않는다
  assert.equal(log.filter(([, init]) => JSON.parse(init.body || '{}').action === 'save').length, 0);
});

test('getSession 이 예외를 던져도 서버 쿠키로 복구한다', async () => {
  mockSessionStorage();
  const keep = await fresh();
  mockFetch(restoredFrom({ access_token: 'a3', refresh_token: 'r3' }));
  const sb = fakeSupabase(null);
  sb.auth.getSession = async () => { throw new Error('네트워크'); };
  const out = await keep.restoreSession(sb);
  assert.equal(out.user.id, 'u1');
});

test('통신 문제로 복구에 실패하면 로그아웃으로 단정하지 않고 한 번 더 시도한다', async () => {
  mockSessionStorage();
  const keep = await fresh();
  const log = mockFetch(async (url, init, n) => {
    if (n === 1) throw new Error('콜드 스타트 중 연결 끊김');
    return { ok: true, status: 200, json: async () => ({ session: { access_token: 'a4', refresh_token: 'r4' } }) };
  });
  const out = await keep.restoreSession(fakeSupabase(null), { retries: 1 });
  assert.equal(out.user.id, 'u1');
  assert.equal(log.length, 2);
});

test('끝내 통신 문제면 이 탭에서 포기하지 않고 다음 기회(화면 복귀·로그아웃 감지)에 다시 시도한다', async () => {
  mockSessionStorage();
  const keep = await fresh();
  const log = mockFetch(async () => { throw new Error('오프라인'); });
  assert.equal(await keep.restoreSession(fakeSupabase(null), { retries: 0 }), null);
  assert.equal(log.length, 1);
  // 확실한 답이 아니었으므로 다시 시도한다
  await keep.restoreSession(fakeSupabase(null), { retries: 0 });
  assert.equal(log.length, 2);
});

test('복구할 쿠키가 없다는 확실한 답이면 같은 탭에서는 다시 묻지 않는다', async () => {
  mockSessionStorage();
  const keep = await fresh();
  const log = mockFetch(noCookie);
  assert.equal(await keep.restoreSession(fakeSupabase(null)), null);
  assert.equal(await keep.restoreSession(fakeSupabase(null)), null);
  assert.equal(log.length, 1);
});

test('서버가 요청을 거부(403)하면 로그아웃으로 두고 다시 묻지 않는다', async () => {
  mockSessionStorage();
  const keep = await fresh();
  const log = mockFetch(async () => ({ ok: false, status: 403, json: async () => ({ error: '허용되지 않은 요청입니다.' }) }));
  assert.equal(await keep.restoreSession(fakeSupabase(null)), null);
  assert.equal(log.length, 1);
  assert.equal(await keep.restoreSession(fakeSupabase(null)), null);
  assert.equal(log.length, 1);
});

test('서버 오류(5xx)는 쿠키를 지우지 않고 다음 실행에서 다시 시도하도록 남긴다', async () => {
  mockSessionStorage();
  const keep = await fresh();
  const log = mockFetch(async () => ({ ok: false, status: 503, json: async () => ({ error: '설정 없음' }) }));
  assert.equal(await keep.restoreSession(fakeSupabase(null), { retries: 0 }), null);
  await keep.restoreSession(fakeSupabase(null), { retries: 0 });
  assert.equal(log.length, 2, '확실한 답이 아니므로 다음 기회에 다시 시도한다');
});

// ── 보관 흐름 ────────────────────────────────────────────────────────────────

test('로그인할 때 갱신 열쇠를 서버에 보관하고, 같은 열쇠는 다시 보내지 않는다', async () => {
  const keep = await fresh();
  const log = mockFetch(okSave);
  assert.equal(await keep.keepSession({ access_token: 'acc', refresh_token: 'ref-1' }), true);
  assert.equal(await keep.keepSession({ access_token: 'acc', refresh_token: 'ref-1' }), true);
  assert.equal(await keep.keepSession({ access_token: 'acc2', refresh_token: 'ref-2' }), true);
  assert.equal(log.length, 2);
  assert.equal(log[0][1].headers.Authorization, 'Bearer acc');
  assert.deepEqual(JSON.parse(log[0][1].body), { action: 'save', refresh_token: 'ref-1' });
  assert.equal(await keep.keepSession(null), false);
  assert.equal(log.length, 2);
});

test('보관이 한 번 실패하면 기다렸다 다시 보내고, 실패로 끝나면 다음 기회에 다시 시도한다', async () => {
  const keep = await fresh();
  const log = mockFetch(async (url, init, n) => {
    if (n === 1) return { ok: false, status: 500, json: async () => ({}) };
    if (n === 2) return { ok: false, status: 500, json: async () => ({}) };
    return okSave();
  });
  assert.equal(await keep.keepSession({ access_token: 'acc', refresh_token: 'ref-3' }), false);
  assert.equal(log.length, 2, '5xx 는 한 번 더 시도한다');
  assert.equal(await keep.keepSession({ access_token: 'acc', refresh_token: 'ref-3' }), true, '같은 열쇠라도 보관 전이면 다시 보낸다');
  assert.equal(log.length, 3);
});

test('앱을 닫는 순간의 보관은 keepalive 로 보낸다', async () => {
  const keep = await fresh();
  const log = mockFetch(okSave);
  await keep.keepSession({ access_token: 'acc', refresh_token: 'ref-4' }, { keepalive: true });
  assert.equal(log[0][1].keepalive, true);
});

test('로그아웃하면 서버 쿠키를 지운다', async () => {
  const keep = await fresh();
  const log = mockFetch(okSave);
  await keep.clearKeptSession();
  assert.equal(log[0][1].method, 'DELETE');
});

// ── 앱이 켜져 있는 동안 ─────────────────────────────────────────────────────

test('복구가 끝나기 전에는 "로그인 없음"을 화면에 알리지 않는다(로그인 버튼이 깜빡이지 않게)', async () => {
  mockSessionStorage();
  mockDom();
  const keep = await fresh();
  mockFetch(restoredFrom({ access_token: 'a5', refresh_token: 'r5' }));
  const sb = fakeSupabase(null);
  const states = [];
  const watch = keep.watchSession(sb, s => states.push(s));
  // 앱이 켜질 때 흔히 오는 INITIAL_SESSION(null) — 아직 복구 중이므로 화면을 로그아웃으로 바꾸면 안 된다
  sb.fire('INITIAL_SESSION', null);
  assert.equal(states.length, 0);
  await tick(10);
  assert.equal(states.length, 1);
  assert.equal(states[0].known, true);
  assert.equal(states[0].user.id, 'u1');
  watch.stop();
});

test('기기에도 쿠키도 없으면 복구가 끝난 뒤 로그아웃 상태로 알린다', async () => {
  mockSessionStorage();
  mockDom();
  const keep = await fresh();
  mockFetch(noCookie);
  const sb = fakeSupabase(null);
  const states = [];
  const watch = keep.watchSession(sb, s => states.push(s));
  sb.fire('INITIAL_SESSION', null);
  await tick(10);
  assert.deepEqual(states, [{ user: null, known: true }]);
  watch.stop();
});

test('토큰이 갱신되면 서버 쿠키를 새 열쇠로 바꾼다', async () => {
  mockSessionStorage();
  mockDom();
  const keep = await fresh();
  const log = mockFetch(okSave);
  const sb = fakeSupabase(null);
  const watch = keep.watchSession(sb, () => {});
  await tick();
  sb.fire('TOKEN_REFRESHED', { access_token: 'a6', refresh_token: 'r6', user: { id: 'u1' } });
  await tick();
  const saves = log.filter(([, init]) => JSON.parse(init.body || '{}').action === 'save');
  assert.equal(saves.at(-1)[1].headers.Authorization, 'Bearer a6');
  assert.equal(JSON.parse(saves.at(-1)[1].body).refresh_token, 'r6');
  watch.stop();
});

test('갱신 실패로 세션이 끊기면 화면을 로그아웃으로 바꾸기 전에 쿠키로 되살려 본다', async () => {
  mockSessionStorage();
  mockDom();
  const keep = await fresh();
  const log = mockFetch(async (url, init) => {
    if (JSON.parse(init.body || '{}').action === 'restore') return { ok: true, status: 200, json: async () => ({ session: { access_token: 'a7', refresh_token: 'r7' } }) };
    return okSave();
  });
  const sb = fakeSupabase({ access_token: 'a0', refresh_token: 'r0', user: { id: 'u1' } });
  const states = [];
  const watch = keep.watchSession(sb, s => states.push(s));
  await tick();
  sb.fire('SIGNED_OUT', null);
  await tick(10);
  assert.equal(states.at(-1).user.id, 'u1', '끊긴 로그인을 쿠키로 되살린다');
  assert.ok(log.some(([, init]) => JSON.parse(init.body || '{}').action === 'restore'));
  watch.stop();
});

test('사용자가 직접 로그아웃하면 되살리지 않는다', async () => {
  mockSessionStorage();
  mockDom();
  const keep = await fresh();
  const log = mockFetch(okSave);
  const sb = fakeSupabase({ access_token: 'a0', refresh_token: 'r0', user: { id: 'u1' } });
  const states = [];
  const watch = keep.watchSession(sb, s => states.push(s));
  await tick();
  await keep.clearKeptSession();
  const before = log.length;
  sb.fire('SIGNED_OUT', null);
  await tick(10);
  assert.equal(states.at(-1).user, null);
  assert.equal(log.length, before, '복구 요청을 보내지 않는다');
  watch.stop();
});

test('보관에 실패했던 열쇠는 화면으로 돌아올 때 다시 보관한다', async () => {
  mockSessionStorage();
  const dom = mockDom();
  const keep = await fresh();
  let fail = true;
  const log = mockFetch(async () => (fail ? { ok: false, status: 503, json: async () => ({}) } : okSave()));
  const sb = fakeSupabase({ access_token: 'a8', refresh_token: 'r8', user: { id: 'u1' } });
  const watch = keep.watchSession(sb, () => {});
  await tick(500); // 첫 보관(한 번 재시도)까지 실패
  assert.equal(log.length, 2, '처음 보관은 한 번 더 시도하고 실패한다');
  fail = false;
  dom.fire('visibilitychange', {});
  await tick(10);
  assert.equal(log.length, 3, '화면 복귀 때 다시 보관한다');
  assert.equal(JSON.parse(log.at(-1)[1].body).refresh_token, 'r8');
  dom.fire('visibilitychange', {});
  await tick(10);
  assert.equal(log.length, 3, '이미 보관한 열쇠는 다시 보내지 않는다');
  watch.stop();
});

// ── 서버·화면 연결 ──────────────────────────────────────────────────────────

test('서버 라우트: HttpOnly·SameSite=Lax 쿠키, 180일, 본인 확인 뒤 저장, 로그아웃 때 삭제', () => {
  const route = read('src/app/api/session/route.js');
  assert.match(route, /HttpOnly; SameSite=Lax/);
  assert.match(route, /const MAX_AGE = 180 \* 24 \* 60 \* 60;/);
  assert.match(route, /await requireUser\(request\);/);
  assert.match(route, /refreshSession\(\{ refresh_token: token \}\)/);
  assert.match(route, /export async function DELETE\(request\)/);
  assert.match(route, /Path=\/api\/session/);
});

test('서버 라우트: 통신 문제(0·5xx)로는 쿠키를 지우지 않고, 4xx 에서만 지운다', () => {
  const route = read('src/app/api/session/route.js');
  assert.match(route, /const status = Number\(error\?\.status\) \|\| 0;/);
  assert.match(route, /const permanent = status >= 400 && status < 500;/);
});

test('서버 라우트: 같은 출처인데 Origin 헤더가 빠진 요청(홈 화면 앱)도 Sec-Fetch-Site 로 받아 준다', () => {
  const route = read('src/app/api/session/route.js');
  assert.match(route, /const site = request\.headers\.get\('sec-fetch-site'\);/);
  assert.match(route, /if \(site && site !== 'same-origin' && site !== 'none'\)/);
  assert.match(route, /if \(origin === 'null'\)/);
});

test('서버 라우트: 보관 여부를 값 없이 알려 주는 GET 을 둔다', () => {
  const route = read('src/app/api/session/route.js');
  assert.match(route, /export async function GET\(request\)/);
  assert.match(route, /keep: !!readCookie\(request\)/);
});

test('화면 연결: 앱이 켜질 때 지켜보기 시작하고, 로그아웃·탈퇴 때 쿠키를 지운다', () => {
  const page = read('src/app/page.js');
  assert.match(page, /import \{ watchSession, clearKeptSession \} from '\.\/lib\/session-keep';/);
  assert.match(page, /watchSession\(supabase,\(\{user\}\)=>\{setUser\(user\);setAuthKnown\(true\)\}\)/);
  assert.match(page, /watch\.stop\(\)/);
  assert.doesNotMatch(page, /restoreSession\(supabase\)/, '복구 순서는 session-keep 한 곳에서만 정한다');
  assert.match(page, /await clearKeptSession\(\);await supabase\.auth\.signOut\(\);clearLocalStudyData\(\);window\.location\.reload\(\)/);
  assert.match(page, /await clearKeptSession\(\);try\{await supabase\.auth\.signOut\(\)\}catch\{\}setUser\(null\)/);
});

test('계정이 바뀐 직후 사용량은 이전 계정의 진행 중 요청을 재사용하지 않고 오래된 응답은 버린다', () => {
  const usage = read('src/app/lib/usage-client.js');
  assert.match(usage, /export function refreshUsage\(force = false\)/);
  assert.match(usage, /if \(inflight && !force\) return inflight;/);
  assert.match(usage, /if \(info && mine === seq\) publish\(info\);/);
  assert.match(read('src/app/UsageBadge.js'), /onAuthStateChange\(\(\) => \{ refreshUsage\(true\); \}\)/);
});
