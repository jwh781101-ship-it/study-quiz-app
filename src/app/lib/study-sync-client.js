'use client';
// 학습 기록 동기화의 브라우저 쪽 연결. localStorage 와 /api/study-data 를 잇는다.
//
// 동기화 규칙(삭제·초기화도 기기 사이에 전해지도록 '마지막으로 받은 서버 버전' 기준으로 판단한다)
//  - 이 기기가 변경한 것이 없고 서버가 바뀌었다면: 서버 기록으로 덮어쓴다(다른 기기의 삭제·초기화 반영).
//  - 이 기기만 변경했다면: 서버에 그대로 올린다(이 기기의 삭제·초기화 반영).
//  - 둘 다 바뀌었거나 처음 연결하는 기기라면: 합집합으로 합친다(어느 쪽 기록도 잃지 않는다).
import { supabase } from '../supabase';
import { mergeStudyData, mergeMateState } from './study-sync';
import { createMate } from './mate';

export const STUDY_KEYS = { wrong: 'wrongNote', stats: 'studyStats', mate: 'studyMate.v1', dday: 'dday', ddayLabel: 'ddayLabel', decks: 'flashDecks', bookmarks: 'englishBookmarks.v1', character: 'character', hideMate: 'hideMate' };
export const SYNC_META_KEY = 'studySyncMeta.v1';
export const SYNC_DIRTY_KEY = 'studySyncDirty';
const PUSH_DELAY = 1200;

const hasWindow = () => typeof window !== 'undefined';

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function writeText(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function readText(key, fallback = '') {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function removeKey(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {}
}

const readMeta = () => {
  const meta = hasWindow() ? readJson(SYNC_META_KEY, null) : null;
  return meta && typeof meta === 'object' && typeof meta.userId === 'string' && typeof meta.rev === 'string' ? meta : null;
};
const isDirty = () => hasWindow() && readText(SYNC_DIRTY_KEY) === '1';
const setDirty = on => (on ? writeText(SYNC_DIRTY_KEY, '1') : removeKey(SYNC_DIRTY_KEY));

export function readLocalStudyData() {
  if (!hasWindow()) return mergeStudyData(null, null);
  const stats = readJson(STUDY_KEYS.stats, null);
  const mate = readJson(STUDY_KEYS.mate, null);
  const decks = readJson(STUDY_KEYS.decks, []);
  const bookmarks = readJson(STUDY_KEYS.bookmarks, null);
  return {
    wrong_notes: Array.isArray(readJson(STUDY_KEYS.wrong, [])) ? readJson(STUDY_KEYS.wrong, []) : [],
    study_stats: stats && typeof stats === 'object' && !Array.isArray(stats) ? stats : {},
    mate_state: mate && typeof mate === 'object' && !Array.isArray(mate) ? mate : createMate(),
    dday: { date: readText(STUDY_KEYS.dday), label: readText(STUDY_KEYS.ddayLabel) },
    extras: {
      flash_decks: Array.isArray(decks) ? decks : [],
      bookmarks: bookmarks && Array.isArray(bookmarks.items) ? bookmarks.items : [],
      prefs: { character: readText(STUDY_KEYS.character), hideMate: readText(STUDY_KEYS.hideMate) },
    },
  };
}

// 서버에서 받은 기록을 기기 저장소에 그대로 반영한다.
// 다만 메이트 XP 는 서버 응답을 기다리는 사이에 이 기기에서 더 쌓였을 수 있으므로(로그인 직후 첫 세트 완료),
// 저장되어 있던 XP·학습일·보상 세션과 최대값으로 합쳐 새 XP 를 덮어쓰지 않는다.
export function writeLocalStudyData(record) {
  if (!hasWindow() || !record) return false;
  const extras = record.extras || {};
  const prefs = extras.prefs || {};
  const bookmarks = Array.isArray(extras.bookmarks) ? extras.bookmarks : [];
  const incomingMate = record.mate_state && typeof record.mate_state === 'object' && !Array.isArray(record.mate_state) ? record.mate_state : createMate();
  const savedMate = readJson(STUDY_KEYS.mate, null);
  const mate = savedMate && typeof savedMate === 'object' && !Array.isArray(savedMate) ? mergeMateState(savedMate, incomingMate) : incomingMate;
  // 같은 기록을 화면에도 돌려주므로 합쳐진 메이트 상태를 기록에 반영해 둔다(호출자는 새로 만든 객체를 넘긴다).
  record.mate_state = mate;
  const results = [
    writeJson(STUDY_KEYS.wrong, Array.isArray(record.wrong_notes) ? record.wrong_notes : []),
    writeJson(STUDY_KEYS.stats, record.study_stats || {}),
    writeJson(STUDY_KEYS.mate, mate),
    writeText(STUDY_KEYS.dday, record.dday?.date || ''),
    writeText(STUDY_KEYS.ddayLabel, record.dday?.label || ''),
    writeJson(STUDY_KEYS.decks, Array.isArray(extras.flash_decks) ? extras.flash_decks : []),
    bookmarks.length || readText(STUDY_KEYS.bookmarks) ? writeJson(STUDY_KEYS.bookmarks, { version: 1, items: bookmarks }) : true,
  ];
  if (prefs.character) results.push(writeText(STUDY_KEYS.character, prefs.character));
  if (prefs.hideMate) results.push(writeText(STUDY_KEYS.hideMate, prefs.hideMate));
  return results.every(Boolean);
}

export function clearLocalStudyData() {
  if (!hasWindow()) return;
  for (const key of Object.values(STUDY_KEYS).concat([SYNC_META_KEY, SYNC_DIRTY_KEY])) removeKey(key);
}

async function session() {
  try {
    const { data } = await supabase.auth.getSession();
    const current = data?.session;
    return { token: current?.access_token || '', userId: current?.user?.id || '' };
  } catch {
    return { token: '', userId: '' };
  }
}

async function readBody(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

// baseRev 는 이 기기가 마지막으로 받은 서버 버전. 서버가 그 뒤 바뀌었다면 conflict 로 돌려받는다.
async function pushRecord(token, record, baseRev) {
  const response = await fetch('/api/study-data', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ data: record, baseRev: baseRev || null }),
  });
  const body = await readBody(response);
  if (response.status === 409 && body?.conflict) return { saved: false, conflict: true, data: body.data, rev: body.updated_at || '' };
  if (!response.ok) return { saved: false, available: true, error: body?.error };
  return { saved: body?.saved !== false, available: body?.available !== false, error: body?.error, rev: body?.updated_at || '' };
}

let lastState = { state: 'idle', at: 0, message: '' };
function remember(next) {
  lastState = { ...next, at: Date.now() };
  if (hasWindow()) {
    try {
      window.dispatchEvent(new CustomEvent('study-sync-state', { detail: lastState }));
    } catch {}
  }
  return lastState;
}

export function getStudySyncState() {
  return lastState;
}

const UNAVAILABLE = '서버 저장소가 아직 준비되지 않아 이 기기에만 저장했어요.';

function writeMeta(userId, rev) {
  if (!userId || !rev) return;
  writeJson(SYNC_META_KEY, { userId, rev });
  setDirty(false);
}

// 로컬 기록을 서버에 올린다. 그 사이 서버가 바뀌었으면 합쳐서 다시 올린다.
async function pushWithMerge(token, userId, record, baseRev) {
  let current = record;
  let rev = baseRev;
  let merged = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const pushed = await pushRecord(token, current, rev);
    if (pushed.conflict) {
      current = mergeStudyData(current, pushed.data);
      rev = pushed.rev;
      merged = true;
      continue;
    }
    if (pushed.saved) {
      writeMeta(userId, pushed.rev);
      return { ok: true, data: current, merged };
    }
    return { ok: false, available: pushed.available, error: pushed.error, data: current };
  }
  return { ok: false, available: true, data: current };
}

function finish(result, base, forceData = false) {
  if (result.ok) {
    const changed = result.merged || forceData;
    if (changed) writeLocalStudyData(result.data);
    return remember({ state: 'synced', data: changed ? result.data : undefined, changed, message: '학습 기록을 계정과 동기화했어요.' });
  }
  if (result.available === false) return remember({ state: 'unavailable', data: base, message: UNAVAILABLE });
  return remember({ state: 'error', data: base, message: '학습 기록을 서버에 저장하지 못했어요.' });
}

// 로그인 직후·화면으로 돌아왔을 때: 서버 기록을 확인해 위 규칙대로 기기와 맞춘다.
// 반환값의 changed 가 true 이면 기기 저장소가 바뀐 것이므로 화면이 새 값을 다시 읽어야 한다.
let inflight = null;
export function syncStudyData() {
  // 로그인·화면 복귀·주기 확인이 겹쳐도 동기화는 한 번에 하나만 돌린다.
  if (!inflight) inflight = runSync().finally(() => { inflight = null; });
  return inflight;
}

async function runSync() {
  const { token, userId } = await session();
  if (!token) return remember({ state: 'guest', message: '' });
  const meta = readMeta();
  const known = meta && meta.userId === userId ? meta : null;
  const dirty = isDirty();
  let response;
  try {
    response = await fetch('/api/study-data' + (known ? '?rev=' + encodeURIComponent(known.rev) : ''), { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
  } catch {
    return remember({ state: 'error', message: '서버에 연결하지 못해 이 기기에만 저장했어요.' });
  }
  const body = await readBody(response);
  if (!response.ok) return remember({ state: 'error', message: typeof body?.error === 'string' ? body.error : '학습 기록을 동기화하지 못했어요.' });
  if (body?.available === false) return remember({ state: 'unavailable', message: UNAVAILABLE });

  const local = readLocalStudyData();
  const serverUnchanged = !!body?.unchanged;
  const serverRev = body?.updated_at || '';

  if (known && serverUnchanged) {
    if (!dirty) return remember({ state: 'synced', changed: false, message: '학습 기록이 최신이에요.' });
    return finish(await pushWithMerge(token, userId, mergeStudyData(local, null), known.rev), local);
  }
  if (known && !dirty) {
    const incoming = mergeStudyData(null, body.data);
    writeLocalStudyData(incoming);
    writeMeta(userId, serverRev);
    return remember({ state: 'synced', data: incoming, changed: true, message: '다른 기기의 학습 기록을 불러왔어요.' });
  }
  if (known && dirty) {
    // 이 기기도 서버도 바뀐 경우: 합집합으로 합친다.
    const merged = mergeStudyData(local, body.data);
    writeLocalStudyData(merged);
    return finish(await pushWithMerge(token, userId, merged, serverRev), merged, true);
  }
  // 이 계정과 처음 연결하는 기기: 이 기기 기록과 서버 기록을 합친다.
  const merged = mergeStudyData(local, serverRev ? body.data : null);
  writeLocalStudyData(merged);
  return finish(await pushWithMerge(token, userId, merged, serverRev || null), merged, true);
}

let timer = null;

// 기록이 바뀐 뒤에 호출한다. 바로 '변경됨'으로 표시해 두고, 연속 변경은 한 번으로 묶어 서버에 올린다.
export function queueStudyPush() {
  if (!hasWindow()) return;
  setDirty(true);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    flushStudyPush();
  }, PUSH_DELAY);
}

export async function flushStudyPush() {
  const { token, userId } = await session();
  if (!token) return;
  const meta = readMeta();
  // 이 계정과 처음 연결하는 기기라면 서버 기록과 합치는 전체 동기화로 처리한다.
  if (!meta || meta.userId !== userId) {
    await syncStudyData();
    return;
  }
  try {
    const result = await pushWithMerge(token, userId, readLocalStudyData(), meta.rev);
    if (result.ok) {
      if (result.merged) writeLocalStudyData(result.data);
      remember({ state: 'synced', data: result.merged ? result.data : undefined, changed: result.merged, message: '학습 기록을 계정에 저장했어요.' });
    } else if (result.available === false) remember({ state: 'unavailable', message: UNAVAILABLE });
    else remember({ state: 'error', message: '학습 기록을 서버에 저장하지 못했어요.' });
  } catch {
    remember({ state: 'error', message: '서버에 연결하지 못해 학습 기록을 올리지 못했어요.' });
  }
}
