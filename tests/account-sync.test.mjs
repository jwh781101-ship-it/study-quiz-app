import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const toDataURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');

const mateURL = toDataURL(read('src/app/lib/mate.js'));
const reviewURL = toDataURL(read('src/app/lib/review.js'));
const dailyURL = toDataURL(read('src/app/lib/study-daily.js'));
const flashURL = toDataURL(read('src/app/lib/flashcards.js').replace("'./review'", JSON.stringify(reviewURL)).replace("'./study-daily'", JSON.stringify(dailyURL)));
const syncURL = toDataURL(read('src/app/lib/study-sync.js').replace("'./mate'", JSON.stringify(mateURL)).replace("'./flashcards'", JSON.stringify(flashURL)).replace("'./review'", JSON.stringify(reviewURL)).replace("'./study-daily'", JSON.stringify(dailyURL)));
const sync = await import(syncURL);
const clientCode = read('src/app/lib/study-sync-client.js')
  .replace("import { supabase } from '../supabase';", 'const supabase = { auth: { getSession: () => globalThis.__supabase.auth.getSession() } };')
  .replace("'./study-sync'", JSON.stringify(syncURL))
  .replace("'./mate'", JSON.stringify(mateURL));
const client = await import(toDataURL(clientCode));
const account = await import(toDataURL(read('src/app/lib/account-id.js')));

// ---- 기기(localStorage)와 서버(user_study_data 한 행)를 흉내 낸다 ----
function device() {
  const map = new Map();
  return { getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key), map };
}
let server;
const useDevice = dev => { globalThis.window = { localStorage: dev, dispatchEvent() {} }; };
beforeEach(() => {
  server = { row: null, version: 0 };
  globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
  globalThis.__supabase = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'user-1' } } } }) } };
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || 'GET';
    if (method === 'GET') {
      const rev = new URL(url, 'https://app.test').searchParams.get('rev');
      if (rev && server.row && server.row.updated_at === rev) return reply(200, { available: true, saved: true, unchanged: true, updated_at: rev });
      return reply(200, { available: true, saved: true, data: sync.normalizeStudyRecord(server.row), updated_at: server.row?.updated_at || null });
    }
    const body = JSON.parse(init.body);
    if (server.row && body.baseRev !== server.row.updated_at) return reply(409, { available: true, saved: false, conflict: true, data: sync.normalizeStudyRecord(server.row), updated_at: server.row.updated_at });
    server.version++;
    server.row = { ...sync.normalizeStudyRecord(body.data), updated_at: '2026-12-03T00:00:' + String(server.version).padStart(2, '0') + 'Z' };
    return reply(200, { available: true, saved: true, data: sync.normalizeStudyRecord(body.data), updated_at: server.row.updated_at });
  };
});

const note = (id, extra = {}) => ({ id, date: '2026. 12. 3.', subject: '과학', grade: '중2', question: '문제 ' + id, answer: '정답 ' + id, myAnswer: '내 답', explanation: '해설', ...extra });
const deck = (id, cards = 2) => ({ id, title: '덱 ' + id, subject: '과학', grade: '중2', createdAt: 1000 + Number(id.replace(/\D/g, '') || 0), cards: Array.from({ length: cards }, (_, i) => ({ id: id + '-c' + i, front: '앞 ' + i, back: '뒤 ' + i })) });
const put = (dev, key, value) => dev.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
const get = (dev, key) => JSON.parse(dev.getItem(key) || 'null');

test('암기 카드·단어장·기기 설정도 계정 기록에 담긴다', () => {
  const local = { extras: { flash_decks: [deck('d1')], bookmarks: [{ word: 'apple', meaning: '사과' }], prefs: { character: 'cat', hideMate: '1' } } };
  const record = sync.normalizeStudyRecord(local);
  assert.equal(record.extras.flash_decks.length, 1);
  assert.equal(record.extras.flash_decks[0].cards.length, 2);
  assert.deepEqual(record.extras.bookmarks, [{ word: 'apple', meaning: '사과' }]);
  assert.deepEqual(record.extras.prefs, { character: 'cat', hideMate: '1' });
  assert.deepEqual(sync.normalizeStudyRecord({ extras: { prefs: { character: 'hack', hideMate: 'x' }, bookmarks: [{ word: '' }, 3] } }).extras, { flash_decks: [], bookmarks: [], prefs: { character: '', hideMate: '' } });
});

test('합집합 병합은 덱·카드·단어를 합치고 복습을 더 한 카드의 일정을 쓴다', () => {
  const a = deck('d1');
  const b = deck('d1', 3);
  b.cards[0] = { ...b.cards[0], box: 2, due: '2026-12-10', reviews: 2, lastReview: '2026-12-03' };
  const merged = sync.mergeExtras({ flash_decks: [a], bookmarks: [{ word: 'a' }], prefs: { character: 'dog', hideMate: '' } }, { flash_decks: [b, deck('d2')], bookmarks: [{ word: 'a' }, { word: 'b' }], prefs: { character: 'cat', hideMate: '1' } });
  assert.equal(merged.flash_decks.length, 2);
  assert.equal(merged.flash_decks.find(item => item.id === 'd1').cards.length, 3);
  assert.equal(merged.flash_decks.find(item => item.id === 'd1').cards[0].box, 2);
  assert.deepEqual(merged.bookmarks.map(item => item.word), ['a', 'b']);
  assert.deepEqual(merged.prefs, { character: 'dog', hideMate: '1' });
  assert.deepEqual(sync.mergeExtras(merged, merged), merged);
});

test('처음 연결한 두 기기는 기록을 합치고 이후 서로 같은 기록을 본다', async () => {
  const pc = device();
  const phone = device();
  put(pc, 'wrongNote', [note(1)]);
  put(pc, 'flashDecks', [deck('d1')]);
  put(pc, 'englishBookmarks.v1', { version: 1, items: [{ word: 'apple' }] });
  put(pc, 'character', 'cat');
  useDevice(pc);
  assert.equal((await client.syncStudyData()).state, 'synced');
  assert.equal(server.row.extras.flash_decks.length, 1);

  put(phone, 'wrongNote', [note(2)]);
  useDevice(phone);
  const result = await client.syncStudyData();
  assert.equal(result.changed, true);
  assert.deepEqual(get(phone, 'wrongNote').map(item => item.id).sort(), [1, 2]);
  assert.equal(get(phone, 'flashDecks')[0].id, 'd1');
  assert.equal(get(phone, 'englishBookmarks.v1').items[0].word, 'apple');
  assert.equal(phone.getItem('character'), 'cat');

  useDevice(pc);
  await client.syncStudyData();
  assert.deepEqual(get(pc, 'wrongNote').map(item => item.id).sort(), [1, 2]);
});

test('한 기기의 삭제·초기화는 다른 기기에도 그대로 전해진다', async () => {
  const pc = device();
  const phone = device();
  put(pc, 'wrongNote', [note(1), note(2)]);
  put(pc, 'studyStats', { totalQuiz: 3, totalCorrect: 5, totalQuestions: 9, subjectStats: { 과학: { total: 9, correct: 5 } }, recentDates: [] });
  put(pc, 'flashDecks', [deck('d1'), deck('d2')]);
  useDevice(pc);
  await client.syncStudyData();
  useDevice(phone);
  await client.syncStudyData();
  assert.equal(get(phone, 'wrongNote').length, 2);

  // PC 에서 오답 하나 삭제, 통계 초기화, 카드 묶음 삭제(화면으로 돌아오면 먼저 최신 기록을 받는다)
  useDevice(pc);
  await client.syncStudyData();
  put(pc, 'wrongNote', [note(1)]);
  pc.removeItem('studyStats');
  put(pc, 'flashDecks', [deck('d1')]);
  client.queueStudyPush();
  await client.flushStudyPush();

  useDevice(phone);
  const result = await client.syncStudyData();
  assert.equal(result.changed, true);
  assert.deepEqual(get(phone, 'wrongNote').map(item => item.id), [1]);
  assert.equal(get(phone, 'studyStats').totalQuiz, 0);
  assert.deepEqual(get(phone, 'flashDecks').map(item => item.id), ['d1']);
});

test('두 기기가 동시에 바뀌면 어느 쪽 기록도 잃지 않고 합친다', async () => {
  const pc = device();
  const phone = device();
  put(pc, 'wrongNote', [note(1)]);
  useDevice(pc);
  await client.syncStudyData();
  useDevice(phone);
  await client.syncStudyData();

  useDevice(pc);
  put(pc, 'wrongNote', [note(1), note(2)]);
  client.queueStudyPush();
  await client.flushStudyPush();

  useDevice(phone);
  put(phone, 'wrongNote', [note(1), note(3)]);
  put(phone, 'englishBookmarks.v1', { version: 1, items: [{ word: 'pear' }] });
  client.queueStudyPush();
  await client.flushStudyPush();

  assert.deepEqual(server.row.wrong_notes.map(item => item.id).sort(), [1, 2, 3]);
  assert.deepEqual(get(phone, 'wrongNote').map(item => item.id).sort(), [1, 2, 3]);
  assert.equal(server.row.extras.bookmarks[0].word, 'pear');
});

test('비회원이면 서버를 건드리지 않는다', async () => {
  globalThis.__supabase = { auth: { getSession: async () => ({ data: { session: null } }) } };
  let called = false;
  globalThis.fetch = async () => { called = true; return { ok: true, status: 200, json: async () => ({}) }; };
  useDevice(device());
  assert.equal((await client.syncStudyData()).state, 'guest');
  await client.flushStudyPush();
  assert.equal(called, false);
});

test('아이디 규칙: 소문자·숫자·밑줄 4~20자, 비밀번호는 영문+숫자 8자 이상', () => {
  assert.equal(account.checkUsername('Kim_01'), '');
  assert.equal(account.normalizeUsername('  Kim_01 '), 'kim_01');
  assert.notEqual(account.checkUsername('abc'), '');
  assert.notEqual(account.checkUsername('한글아이디'), '');
  assert.notEqual(account.checkUsername('a'.repeat(21)), '');
  assert.notEqual(account.checkUsername('a b c d'), '');
  assert.notEqual(account.checkUsername('____'), '');
  assert.equal(account.checkPassword('abcd1234', 'kim_01'), '');
  assert.notEqual(account.checkPassword('abc123', 'kim_01'), '');
  assert.notEqual(account.checkPassword('abcdefgh', 'kim_01'), '');
  assert.notEqual(account.checkPassword('12345678', 'kim_01'), '');
  assert.notEqual(account.checkPassword('kim_kim1', 'Kim_Kim1'), '');
});

test('아이디 계정은 예약 도메인 이메일로 저장되고 화면에는 아이디로 보인다', () => {
  assert.equal(account.usernameToEmail('Kim_01'), 'kim_01@' + account.ID_EMAIL_DOMAIN);
  assert.equal(account.isIdAccountEmail('kim_01@' + account.ID_EMAIL_DOMAIN), true);
  assert.equal(account.isIdAccountEmail('kim@gmail.com'), false);
  assert.equal(account.accountLabel({ email: 'kim_01@' + account.ID_EMAIL_DOMAIN }), '아이디 kim_01');
  assert.equal(account.accountLabel({ email: 'kim@gmail.com' }), 'kim@gmail.com');
});

test('이메일 로그인: @가 들어오면 이메일로 보고 형식을 검사한다', () => {
  assert.equal(account.looksLikeEmail('kim@gmail.com'), true);
  assert.equal(account.looksLikeEmail('kim_01'), false);
  assert.equal(account.normalizeEmail('  Kim@Gmail.com '), 'kim@gmail.com');
  assert.equal(account.checkEmail('kim@gmail.com'), '');
  assert.notEqual(account.checkEmail('kim@gmail'), '');
  assert.notEqual(account.checkEmail('kim @gmail.com'), '');
  assert.notEqual(account.checkEmail(''), '');
  const panel = read('src/app/LoginPanel.js');
  assert.match(panel, /resetPasswordForEmail\(/);
  assert.match(panel, /\/auth\/reset/);
  assert.match(panel, /비밀번호를 잊었나요/);
});

test('로그인 직후 병합이 기기에서 새로 쌓은 메이트 XP를 덮어쓰지 않는다', () => {
  const dev = device();
  useDevice(dev);
  put(dev, client.STUDY_KEYS.mate, { version: 1, xp: 90, totalSessions: 2, totalQuestions: 10, lastStudyDate: '2026-12-06', studyDays: ['2026-12-06'], rewardedSessions: ['quiz-new'], equipped: { background: 'sky', accessory: 'none' } });
  client.writeLocalStudyData({ wrong_notes: [], study_stats: {}, mate_state: { version: 1, xp: 20, totalSessions: 1, totalQuestions: 5, lastStudyDate: '2026-12-05', studyDays: ['2026-12-05'], rewardedSessions: ['quiz-old'], equipped: { background: 'sky', accessory: 'none' } }, dday: {}, extras: {} });
  const mate = get(dev, client.STUDY_KEYS.mate);
  assert.equal(mate.xp, 90);
  assert.deepEqual(mate.studyDays, ['2026-12-05', '2026-12-06']);
  assert.ok(mate.rewardedSessions.includes('quiz-new'));
  assert.ok(mate.rewardedSessions.includes('quiz-old'));
});

test('서버 XP가 더 높으면 서버 값을 쓴다', () => {
  const dev = device();
  useDevice(dev);
  put(dev, client.STUDY_KEYS.mate, { version: 1, xp: 20, equipped: { background: 'sky', accessory: 'none' } });
  client.writeLocalStudyData({ wrong_notes: [], study_stats: {}, mate_state: { version: 1, xp: 120, equipped: { background: 'sky', accessory: 'none' } }, dday: {}, extras: {} });
  assert.equal(get(dev, client.STUDY_KEYS.mate).xp, 120);
});

test('가입 API 는 확인되지 않은 실제 이메일을 받지 않고 서버가 확인된 계정으로 만든다', () => {
  const route = read('src/app/api/auth/signup/route.js');
  assert.match(route, /email_confirm: true/);
  assert.match(route, /usernameToEmail\(username\)/);
  assert.match(route, /checkUsername\(username\)/);
  assert.match(route, /checkOrigin\(request\)/);
});

test('설정 화면은 구글과 아이디 로그인을 모두 제공하고 로그아웃 전에 기록을 올린다', () => {
  const page = read('src/app/page.js');
  const panel = read('src/app/LoginPanel.js');
  assert.match(page, /<LoginPanel onMessage=\{setStorageWarning\}\/>/);
  assert.match(page, /await flushStudyPush\(\)/);
  assert.match(panel, /signInWithOAuth\(\{ provider: 'google'/);
  assert.match(panel, /signInWithPassword\(\{ email: emailLogin \? normalizeEmail\(username\) : usernameToEmail\(name\), password \}\)/);
  assert.match(panel, /\/api\/auth\/signup/);
});

test('카드·단어장·설정을 바꾸면 동기화를 유발한다', () => {
  assert.match(read('src/app/Flashcards.js'), /queueStudyPush\(\);\s*return true;/);
  assert.match(read('src/app/english.js'), /setBookmarkWarning\(""\); queueStudyPush\(\)/);
  const page = read('src/app/page.js');
  assert.match(page, /setCharacter\(id\);queueStudyPush\(\)/);
  assert.match(page, /setHideMate\(hide\);queueStudyPush\(\)/);
  assert.match(page, /if\(!writeStored\(DECK_KEY,list\)\)return null;queueStudyPush\(\)/);
});

test('아이디 계정에는 구글 연결 버튼이 있고 이미 쓰는 구글 계정은 안내한다', () => {
  const panel = read('src/app/LoginPanel.js');
  assert.match(panel, /export function LinkGoogle/);
  assert.match(panel, /linkIdentity\(\{ provider: 'google'/);
  assert.match(panel, /getUserIdentities\(\)/);
  assert.match(panel, /이미 다른 계정으로 쓰이고 있어서/);
  assert.match(read('src/app/page.js'), /<LinkGoogle user=\{user\} onMessage=\{setStorageWarning\}\/>/);
});

test('이미 다른 계정에 연결된 구글 계정으로 돌아오면 설정 화면에서 이유를 알려 준다', () => {
  const page = read('src/app/page.js');
  assert.match(page, /error_code'\)==='identity_already_exists'/);
  assert.match(page, /setScreen\('settings'\)/);
});

test('구글 로그인과 연결은 매번 계정 선택 화면을 보여 준다', () => {
  const panel = read('src/app/LoginPanel.js');
  assert.equal((panel.match(/prompt: 'select_account'/g) || []).length, 2);
});
