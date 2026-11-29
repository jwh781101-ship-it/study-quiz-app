'use client';
// 학습 기록 동기화의 브라우저 쪽 연결. localStorage 와 /api/study-data 를 잇는다.
import { supabase } from '../supabase';
import { mergeStudyData } from './study-sync';
import { createMate } from './mate';

export const STUDY_KEYS = { wrong: 'wrongNote', stats: 'studyStats', mate: 'studyMate.v1', dday: 'dday', ddayLabel: 'ddayLabel' };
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

export function readLocalStudyData() {
  if (!hasWindow()) return mergeStudyData(null, null);
  const stats = readJson(STUDY_KEYS.stats, null);
  const mate = readJson(STUDY_KEYS.mate, null);
  return {
    wrong_notes: Array.isArray(readJson(STUDY_KEYS.wrong, [])) ? readJson(STUDY_KEYS.wrong, []) : [],
    study_stats: stats && typeof stats === 'object' && !Array.isArray(stats) ? stats : {},
    mate_state: mate && typeof mate === 'object' && !Array.isArray(mate) ? mate : createMate(),
    dday: { date: readText(STUDY_KEYS.dday), label: readText(STUDY_KEYS.ddayLabel) },
  };
}

// 서버에서 받은 병합 결과를 기기 저장소에 그대로 반영한다.
export function writeLocalStudyData(record) {
  if (!hasWindow() || !record) return false;
  const ok = [
    writeJson(STUDY_KEYS.wrong, Array.isArray(record.wrong_notes) ? record.wrong_notes : []),
    writeJson(STUDY_KEYS.stats, record.study_stats || {}),
    writeJson(STUDY_KEYS.mate, record.mate_state || createMate()),
    writeText(STUDY_KEYS.dday, record.dday?.date || ''),
    writeText(STUDY_KEYS.ddayLabel, record.dday?.label || ''),
  ];
  return ok.every(Boolean);
}

export function clearLocalStudyData() {
  if (!hasWindow()) return;
  for (const key of [STUDY_KEYS.wrong, STUDY_KEYS.stats, STUDY_KEYS.mate, STUDY_KEYS.dday, STUDY_KEYS.ddayLabel]) {
    try {
      window.localStorage.removeItem(key);
    } catch {}
  }
}

async function accessToken() {
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || '';
  } catch {
    return '';
  }
}

async function pushRecord(token, record) {
  const response = await fetch('/api/study-data', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(record),
  });
  let body = {};
  try {
    body = await response.json();
  } catch {}
  if (!response.ok) return { saved: false, available: true, error: body?.error };
  return { saved: body?.saved !== false, available: body?.available !== false, error: body?.error };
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

// 로그인 직후 한 번: 서버 기록을 받아 기기 기록과 병합하고 양쪽에 저장한다.
export async function syncStudyData() {
  const token = await accessToken();
  if (!token) return remember({ state: 'guest', message: '' });
  let response;
  try {
    response = await fetch('/api/study-data', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
  } catch {
    return remember({ state: 'error', message: '서버에 연결하지 못해 이 기기에만 저장했어요.' });
  }
  let body = {};
  try {
    body = await response.json();
  } catch {}
  if (!response.ok) return remember({ state: 'error', message: typeof body?.error === 'string' ? body.error : '학습 기록을 동기화하지 못했어요.' });
  if (body?.available === false) {
    return remember({ state: 'unavailable', message: '서버 저장소가 아직 준비되지 않아 이 기기에만 저장했어요.' });
  }
  const merged = mergeStudyData(readLocalStudyData(), body?.data);
  writeLocalStudyData(merged);
  const pushed = await pushRecord(token, merged);
  if (pushed.saved) return remember({ state: 'synced', data: merged, message: '학습 기록을 계정과 동기화했어요.' });
  if (pushed.available === false) return remember({ state: 'unavailable', data: merged, message: '서버 저장소가 아직 준비되지 않아 이 기기에만 저장했어요.' });
  return remember({ state: 'error', data: merged, message: '학습 기록을 서버에 저장하지 못했어요.' });
}

let timer = null;

// 문제 채점·오답 삭제·통계 초기화·메이트 변경·목표일 저장 뒤에 호출한다.
// 연속 변경은 한 번으로 묶어 서버에 올린다.
export function queueStudyPush() {
  if (!hasWindow()) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    flushStudyPush();
  }, PUSH_DELAY);
}

export async function flushStudyPush() {
  const token = await accessToken();
  if (!token) return;
  const record = readLocalStudyData();
  try {
    const result = await pushRecord(token, record);
    if (result.saved) remember({ state: 'synced', message: '학습 기록을 계정에 저장했어요.' });
    else if (result.available === false) remember({ state: 'unavailable', message: '서버 저장소가 아직 준비되지 않아 이 기기에만 저장했어요.' });
    else remember({ state: 'error', message: '학습 기록을 서버에 저장하지 못했어요.' });
  } catch {
    remember({ state: 'error', message: '서버에 연결하지 못해 학습 기록을 올리지 못했어요.' });
  }
}
