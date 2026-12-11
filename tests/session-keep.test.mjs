import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const keep = await import('data:text/javascript;base64,' + Buffer.from(read('src/app/lib/session-keep.js')).toString('base64'));

function fakeSupabase(initial) {
  const calls = [];
  return {
    calls,
    auth: {
      getSession: async () => ({ data: { session: initial } }),
      setSession: async s => { calls.push(['setSession', s]); return { data: { session: { ...s, user: { id: 'u1' } } }, error: null }; },
    },
  };
}
function mockFetch(handler) {
  const log = [];
  globalThis.fetch = async (url, init) => { log.push([url, init]); return handler(url, init); };
  return log;
}
function mockSessionStorage() {
  const store = new Map();
  globalThis.sessionStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
}

test('기기에 로그인이 남아 있으면 서버에 묻지 않고 그대로 쓴다', async () => {
  mockSessionStorage();
  const log = mockFetch(async () => { throw new Error('호출되면 안 됨'); });
  const s = { access_token: 'a', refresh_token: 'r', user: { id: 'u0' } };
  assert.equal(await keep.restoreSession(fakeSupabase(s)), s);
  assert.equal(log.length, 0);
});

test('기기 저장소가 비었으면 서버 쿠키로 로그인을 복구한다', async () => {
  mockSessionStorage();
  const log = mockFetch(async () => ({ ok: true, json: async () => ({ session: { access_token: 'a2', refresh_token: 'r2' } }) }));
  const sb = fakeSupabase(null);
  const out = await keep.restoreSession(sb);
  assert.equal(out.user.id, 'u1');
  assert.deepEqual(sb.calls[0], ['setSession', { access_token: 'a2', refresh_token: 'r2' }]);
  assert.equal(log[0][0], '/api/session');
  assert.equal(JSON.parse(log[0][1].body).action, 'restore');
  assert.equal(log[0][1].credentials, 'same-origin');
});

test('복구할 쿠키가 없으면 로그아웃 상태로 두고 같은 탭에서는 다시 묻지 않는다', async () => {
  mockSessionStorage();
  const log = mockFetch(async () => ({ ok: true, json: async () => ({ session: null }) }));
  assert.equal(await keep.restoreSession(fakeSupabase(null)), null);
  assert.equal(await keep.restoreSession(fakeSupabase(null)), null);
  assert.equal(log.length, 1);
});

test('서버가 실패해도 예외 없이 null 을 돌려준다', async () => {
  mockSessionStorage();
  mockFetch(async () => { throw new Error('네트워크 끊김'); });
  assert.equal(await keep.restoreSession(fakeSupabase(null)), null);
});

test('로그인할 때 갱신 열쇠를 서버에 보관하고, 같은 열쇠는 다시 보내지 않는다', async () => {
  const log = mockFetch(async () => ({ ok: true, json: async () => ({ ok: true }) }));
  await keep.keepSession({ access_token: 'acc', refresh_token: 'ref-1' });
  await keep.keepSession({ access_token: 'acc', refresh_token: 'ref-1' });
  await keep.keepSession({ access_token: 'acc2', refresh_token: 'ref-2' });
  assert.equal(log.length, 2);
  assert.equal(log[0][1].headers.Authorization, 'Bearer acc');
  assert.deepEqual(JSON.parse(log[0][1].body), { action: 'save', refresh_token: 'ref-1' });
  await keep.keepSession(null);
  assert.equal(log.length, 2);
});

test('로그아웃하면 서버 쿠키를 지운다', async () => {
  const log = mockFetch(async () => ({ ok: true }));
  await keep.clearKeptSession();
  assert.equal(log[0][1].method, 'DELETE');
});

test('서버 라우트: HttpOnly·SameSite=Strict 쿠키, 60일, 본인 확인 뒤 저장, 로그아웃 때 삭제', () => {
  const route = read('src/app/api/session/route.js');
  assert.match(route, /HttpOnly; SameSite=Strict/);
  assert.match(route, /const MAX_AGE = 60 \* 24 \* 60 \* 60;/);
  assert.match(route, /await requireUser\(request\);/);
  assert.match(route, /refreshSession\(\{ refresh_token: token \}\)/);
  assert.match(route, /export async function DELETE\(request\)/);
  assert.match(route, /if \(!request\.headers\.get\('origin'\)\) throw/);
  assert.match(route, /Path=\/api\/session/);
});

test('화면 연결: 시작할 때 복구, 로그인·토큰 갱신 때 보관, 로그아웃·탈퇴 때 삭제', () => {
  const page = read('src/app/page.js');
  assert.match(page, /import \{ keepSession, clearKeptSession, restoreSession \} from '\.\/lib\/session-keep';/);
  assert.match(page, /restoreSession\(supabase\)\.then\(s=>\{if\(live\)\{setUser\(s\?\.user\|\|null\);setAuthKnown\(true\)\}\}\)/);
  assert.match(page, /event==='INITIAL_SESSION'\|\|event==='SIGNED_IN'\|\|event==='TOKEN_REFRESHED'\)\)keepSession\(session\)/);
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
