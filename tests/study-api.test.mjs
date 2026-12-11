import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);

const mateURL = 'data:text/javascript;base64,' + Buffer.from(fs.readFileSync(new URL('src/app/lib/mate.js', root), 'utf8')).toString('base64');
const toDataURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
const syncReviewURL = toDataURL(fs.readFileSync(new URL('src/app/lib/review.js', root), 'utf8'));
const dailyURL = toDataURL(fs.readFileSync(new URL('src/app/lib/study-daily.js', root), 'utf8'));
const syncFlashURL = toDataURL(fs.readFileSync(new URL('src/app/lib/flashcards.js', root), 'utf8').replace("'./review'", JSON.stringify(syncReviewURL)));
const syncCode = fs.readFileSync(new URL('src/app/lib/study-sync.js', root), 'utf8').replace("'./mate'", JSON.stringify(mateURL)).replace("'./flashcards'", JSON.stringify(syncFlashURL)).replace("'./review'", JSON.stringify(syncReviewURL)).replace("'./study-daily'", JSON.stringify(dailyURL));
const syncURL = 'data:text/javascript;base64,' + Buffer.from(syncCode).toString('base64');
const storeCode = fs.readFileSync(new URL('src/app/lib/study-store.js', root), 'utf8').replace("import { createClient } from '@supabase/supabase-js';", 'const createClient=(...a)=>globalThis.__client(...a);');
const storeURL = 'data:text/javascript;base64,' + Buffer.from(storeCode).toString('base64');

async function loadRoute(path) {
  const code = fs.readFileSync(new URL(path, root), 'utf8')
    .replace("'../../lib/study-store'", JSON.stringify(storeURL))
    .replace("'../../lib/study-sync'", JSON.stringify(syncURL));
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}
const studyRoute = await loadRoute('src/app/api/study-data/route.js');
const accountRoute = await loadRoute('src/app/api/account/route.js');

let calls = [];
let options = {};
function client() {
  return {
    auth: {
      getUser: async token => {
        calls.push(['getUser', token]);
        return options.user === null ? { data: { user: null }, error: { message: 'invalid token' } } : { data: { user: options.user || { id: 'user-1', email: 'a@test.dev' } }, error: null };
      },
      admin: {
        deleteUser: async id => {
          calls.push(['deleteUser', id]);
          return { error: options.adminError || null };
        },
      },
    },
    from(table) {
      return {
        select(columns) {
          calls.push(['select', table, columns]);
          return this;
        },
        eq(column, value) {
          calls.push(['eq', table, column, value]);
          return this;
        },
        maybeSingle: async () => ({ data: options.row ?? null, error: options.selectError || null }),
        upsert: (values, config) => {
          calls.push(['upsert', table, values, config]);
          const result = { error: options.upsertError || null };
          return Object.assign(Promise.resolve(result), { select: () => ({ single: async () => ({ data: { updated_at: '2026-12-03T00:00:00Z' }, error: options.upsertError || null }) }) });
        },
        delete: () => ({
          eq: async (column, value) => {
            calls.push(['delete', table, column, value]);
            return { error: (options.deleteErrors || {})[table] || null };
          },
        }),
      };
    },
  };
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test';
  calls = [];
  options = {};
  globalThis.__client = client;
});

const request = (method, body, headers = {}) => new Request('https://app.test/api/study-data', {
  method,
  headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
  ...(body ? { body: JSON.stringify(body) } : {}),
});
const authed = { authorization: 'Bearer access-token' };

test('GET 은 토큰이 없으면 401 로 거절한다', async () => {
  const response = await studyRoute.GET(request('GET'));
  assert.equal(response.status, 401);
  assert.equal(calls.length, 0);
});

test('GET 은 잘못된 Authorization 형식을 거절한다', async () => {
  const response = await studyRoute.GET(request('GET', null, { authorization: 'access-token' }));
  assert.equal(response.status, 401);
});

test('GET 은 본인 행을 정규화해 돌려준다', async () => {
  options.row = { wrong_notes: [{ id: 1, question: '문제', answer: '정답' }], study_stats: { totalQuiz: 1, totalCorrect: 1, totalQuestions: 2 }, mate_state: { xp: 30 }, dday: { date: '2026-12-01', label: '기말' }, updated_at: '2026-11-29T00:00:00Z' };
  const response = await studyRoute.GET(request('GET', null, authed));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.available, true);
  assert.equal(body.data.wrong_notes.length, 1);
  assert.equal(body.data.mate_state.xp, 30);
  assert.equal(body.data.dday.label, '기말');
  assert.equal(body.updated_at, '2026-11-29T00:00:00Z');
  assert.deepEqual(calls.find(c => c[0] === 'eq'), ['eq', 'user_study_data', 'user_id', 'user-1']);
});

test('GET 은 테이블이 없어도 앱을 죽이지 않고 available:false 로 답한다', async () => {
  options.selectError = { code: '42P01', message: 'relation "public.user_study_data" does not exist' };
  const response = await studyRoute.GET(request('GET', null, authed));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.available, false);
  assert.deepEqual(body.data.wrong_notes, []);
});

test('GET 은 마이그레이션 전 캐시 오류(PGRST205)도 폴백한다', async () => {
  options.selectError = { code: 'PGRST205', message: "Could not find the table 'public.user_study_data' in the schema cache" };
  const response = await studyRoute.GET(request('GET', null, authed));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).available, false);
});

test('GET 은 토큰이 만료되면 401 을 돌려준다', async () => {
  options.user = null;
  const response = await studyRoute.GET(request('GET', null, authed));
  assert.equal(response.status, 401);
});

test('PUT 은 학습 데이터를 검증·정규화해 본인 행에 upsert 한다', async () => {
  const response = await studyRoute.PUT(request('PUT', {
    wrong_notes: [{ id: 1, question: '문제', answer: '정답' }, { id: 1, question: '중복', answer: '정답' }, { question: '' }],
    study_stats: { totalQuiz: 2, totalCorrect: 99, totalQuestions: 4, subjectStats: { 과학: { total: 4, correct: 3 } } },
    mate_state: { xp: 50, rewardedSessions: ['a'] },
    dday: { date: '2026-12-01', label: '기말' },
  }, authed));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.saved, true);
  assert.equal(body.data.wrong_notes.length, 1);
  assert.equal(body.data.study_stats.totalCorrect, 4);
  const upsert = calls.find(c => c[0] === 'upsert');
  assert.equal(upsert[1], 'user_study_data');
  assert.equal(upsert[2].user_id, 'user-1');
  assert.equal(upsert[3].onConflict, 'user_id');
  assert.equal(upsert[2].wrong_notes.length, 1);
  assert.equal(upsert[2].mate_state.xp, 50);
});

test('PUT 은 다른 출처의 요청을 거절한다', async () => {
  const response = await studyRoute.PUT(request('PUT', { wrong_notes: [] }, { ...authed, origin: 'https://evil.test' }));
  assert.equal(response.status, 403);
  assert.ok(!calls.some(c => c[0] === 'upsert'));
});

test('PUT 은 JSON 이 아닌 요청과 깨진 JSON 을 거절한다', async () => {
  const plain = await studyRoute.PUT(new Request('https://app.test/api/study-data', { method: 'PUT', headers: authed, body: 'x' }));
  assert.equal(plain.status, 415);
  const broken = await studyRoute.PUT(new Request('https://app.test/api/study-data', { method: 'PUT', headers: { ...authed, 'content-type': 'application/json' }, body: '{' }));
  assert.equal(broken.status, 400);
});

test('PUT 은 테이블이 없으면 저장하지 않고 available:false 로 답한다', async () => {
  options.upsertError = { code: '42P01', message: 'relation "public.user_study_data" does not exist' };
  const response = await studyRoute.PUT(request('PUT', { wrong_notes: [] }, authed));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.available, false);
  assert.equal(body.saved, false);
});

test('PUT 은 인증 없이는 저장하지 않는다', async () => {
  const response = await studyRoute.PUT(request('PUT', { wrong_notes: [] }));
  assert.equal(response.status, 401);
  assert.ok(!calls.some(c => c[0] === 'upsert'));
});

test('회원탈퇴는 학습 기록·프로필을 지우고 계정을 삭제한다', async () => {
  const response = await accountRoute.DELETE(new Request('https://app.test/api/account', { method: 'DELETE', headers: authed }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.deepEqual(calls.filter(c => c[0] === 'delete'), [['delete', 'user_study_data', 'user_id', 'user-1'], ['delete', 'profiles', 'id', 'user-1']]);
  assert.deepEqual(calls.find(c => c[0] === 'deleteUser'), ['deleteUser', 'user-1']);
});

test('회원탈퇴는 테이블이 없어도 계정 삭제를 계속한다', async () => {
  options.deleteErrors = { user_study_data: { code: '42P01', message: 'relation "public.user_study_data" does not exist' }, profiles: { code: '42P01', message: 'relation "public.profiles" does not exist' } };
  const response = await accountRoute.DELETE(new Request('https://app.test/api/account', { method: 'DELETE', headers: authed }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  assert.ok(calls.some(c => c[0] === 'deleteUser'));
});

test('회원탈퇴는 인증이 없으면 아무것도 지우지 않는다', async () => {
  const response = await accountRoute.DELETE(new Request('https://app.test/api/account', { method: 'DELETE' }));
  assert.equal(response.status, 401);
  assert.equal(calls.length, 0);
});

test('회원탈퇴는 다른 출처 요청을 거절한다', async () => {
  const response = await accountRoute.DELETE(new Request('https://app.test/api/account', { method: 'DELETE', headers: { ...authed, origin: 'https://evil.test' } }));
  assert.equal(response.status, 403);
  assert.equal(calls.length, 0);
});

test('회원탈퇴 중 계정 삭제 실패는 오류로 알린다', async () => {
  options.adminError = { message: 'boom' };
  const response = await accountRoute.DELETE(new Request('https://app.test/api/account', { method: 'DELETE', headers: authed }));
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /삭제하지 못했습니다/);
});

test('회원탈퇴 중 다른 DB 오류는 계정을 지우지 않고 실패한다', async () => {
  options.deleteErrors = { user_study_data: { code: '42501', message: 'permission denied' } };
  const response = await accountRoute.DELETE(new Request('https://app.test/api/account', { method: 'DELETE', headers: authed }));
  assert.equal(response.status, 500);
  assert.ok(!calls.some(c => c[0] === 'deleteUser'));
});

test('PUT 은 암기 카드·단어장·설정(extras)을 정규화해 저장한다', async () => {
  const response = await studyRoute.PUT(request('PUT', {
    data: { wrong_notes: [], extras: { flash_decks: [{ id: 'd1', title: '덱', cards: [{ id: 'c1', front: '앞', back: '뒤' }, { front: '', back: 'x' }] }], bookmarks: [{ word: 'apple', meaning: '사과' }, { word: '' }], prefs: { character: 'cat', hideMate: 'x' } } },
    baseRev: null,
  }, authed));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.updated_at, '2026-12-03T00:00:00Z');
  const upsert = calls.find(c => c[0] === 'upsert');
  assert.equal(upsert[2].extras.flash_decks[0].cards.length, 1);
  assert.deepEqual(upsert[2].extras.bookmarks, [{ word: 'apple', meaning: '사과' }]);
  assert.deepEqual(upsert[2].extras.prefs, { character: 'cat', hideMate: '' });
});

test('PUT 은 다른 기기가 먼저 저장했다면 덮어쓰지 않고 409 와 서버 기록을 돌려준다', async () => {
  options.row = { wrong_notes: [{ id: 7, question: '서버 문제', answer: '정답' }], study_stats: {}, mate_state: {}, dday: {}, extras: {}, updated_at: '2026-12-03T00:00:09Z' };
  const response = await studyRoute.PUT(request('PUT', { data: { wrong_notes: [] }, baseRev: '2026-12-03T00:00:01Z' }, authed));
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.conflict, true);
  assert.equal(body.data.wrong_notes[0].id, 7);
  assert.equal(body.updated_at, '2026-12-03T00:00:09Z');
  assert.ok(!calls.some(c => c[0] === 'upsert'));
});

test('PUT 은 마지막으로 받은 서버 버전과 같으면 저장한다', async () => {
  options.row = { wrong_notes: [], study_stats: {}, mate_state: {}, dday: {}, extras: {}, updated_at: '2026-12-03T00:00:09Z' };
  const response = await studyRoute.PUT(request('PUT', { data: { wrong_notes: [] }, baseRev: '2026-12-03T00:00:09Z' }, authed));
  assert.equal(response.status, 200);
  assert.ok(calls.some(c => c[0] === 'upsert'));
});

test('PUT 은 extras 가 없는 예전 요청이면 서버의 extras 를 건드리지 않는다', async () => {
  const response = await studyRoute.PUT(request('PUT', { wrong_notes: [] }, authed));
  assert.equal(response.status, 200);
  const upsert = calls.find(c => c[0] === 'upsert');
  assert.ok(!('extras' in upsert[2]));
});
