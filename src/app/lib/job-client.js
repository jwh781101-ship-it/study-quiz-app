'use client';
// 백그라운드 Job 클라이언트.
// 요청을 보내면 서버가 202와 jobId·jobToken 을 주고, 실제 처리는 서버에서 계속된다.
// 화면을 떠나도 localStorage 에 남아 있다가 돌아왔을 때 결과를 복원한다.
import { aiRequest } from './client';

const PREFIX = 'aiJob.v1.';
// 화면별 작업 키. 같은 화면에서 동시에 하나의 작업만 기억한다.
export const JOB_KEYS = { quiz: 'quiz', solver: 'solver', photo_grade: 'photo_grade' };
// 이 시간이 지난 작업 기록은 복원하지 않는다(서버 정리 주기와 맞춘 값).
const MAX_AGE_MS = 2 * 60 * 60 * 1000;
const POLL_MS = 1800;
const POLL_TIMEOUT_MS = 150000;

const isToken = v => typeof v === 'string' && /^[A-Za-z0-9_-]{20,200}$/.test(v);
const isId = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export function saveActiveJob(key, job) {
  if (!JOB_KEYS[key] || !job || !isId(job.jobId) || !isToken(job.jobToken)) return false;
  const record = { jobId: job.jobId, jobToken: job.jobToken, startedAt: Number(job.startedAt) || Date.now(), meta: job.meta && typeof job.meta === 'object' ? job.meta : {} };
  try { localStorage.setItem(PREFIX + key, JSON.stringify(record)); return true; } catch { return false; }
}

export function readActiveJob(key) {
  if (!JOB_KEYS[key]) return null;
  let raw;
  try { raw = localStorage.getItem(PREFIX + key); } catch { return null; }
  if (!raw) return null;
  let value;
  try { value = JSON.parse(raw); } catch { clearActiveJob(key); return null; }
  const valid = value && isId(value.jobId) && isToken(value.jobToken) && Number.isFinite(value.startedAt) && Date.now() - value.startedAt < MAX_AGE_MS && Date.now() - value.startedAt > -60000;
  if (!valid) { clearActiveJob(key); return null; }
  return { jobId: value.jobId, jobToken: value.jobToken, startedAt: value.startedAt, meta: value.meta && typeof value.meta === 'object' ? value.meta : {} };
}

export function clearActiveJob(key) {
  if (!JOB_KEYS[key]) return;
  try { localStorage.removeItem(PREFIX + key); } catch { /* 저장소를 쓸 수 없어도 계속 진행한다 */ }
}

// 사진 채점은 결과를 그리려면 원본 사진이 필요하므로 작업과 함께 보관한다(기기 저장 공간 한도 안에서만).
const PHOTO_MAX = 1600000;
export function saveJobPhoto(key, photo) {
  if (!JOB_KEYS[key] || !photo || typeof photo.preview !== 'string' || !photo.preview.startsWith('data:image/') || photo.preview.length > PHOTO_MAX) return false;
  try { localStorage.setItem(PREFIX + key + '.photo', JSON.stringify({ preview: photo.preview, type: typeof photo.type === 'string' ? photo.type : 'image/jpeg', base64: typeof photo.base64 === 'string' ? photo.base64 : '' })); return true; } catch { return false; }
}
export function readJobPhoto(key) {
  if (!JOB_KEYS[key]) return null;
  let raw;
  try { raw = localStorage.getItem(PREFIX + key + '.photo'); } catch { return null; }
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value.preview !== 'string' || !value.preview.startsWith('data:image/') || value.preview.length > PHOTO_MAX) return null;
    return { preview: value.preview, type: typeof value.type === 'string' ? value.type : 'image/jpeg', base64: typeof value.base64 === 'string' ? value.base64 : '' };
  } catch { return null; }
}
export function clearJobPhoto(key) {
  if (!JOB_KEYS[key]) return;
  try { localStorage.removeItem(PREFIX + key + '.photo'); } catch { /* 무시 */ }
}

// 화면에 다시 나타났을 때(다른 앱·다른 탭에서 돌아옴)를 알려준다.
export function onJobVisible(callback) {
  if (typeof document === 'undefined' || typeof callback !== 'function') return () => {};
  const handler = () => { if (document.visibilityState === 'visible') callback(); };
  document.addEventListener('visibilitychange', handler);
  window.addEventListener('focus', handler);
  return () => { document.removeEventListener('visibilitychange', handler); window.removeEventListener('focus', handler); };
}

const abortError = () => new DOMException('Aborted', 'AbortError');
function throwIfAborted(signal) { if (signal?.aborted) throw abortError(); }

// 지정 시간만큼 기다리되, 화면이 다시 보이면 기다리지 않고 바로 이어서 확인한다.
function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    let done = false;
    let detach = () => {};
    const finish = (err) => {
      if (done) return; done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      detach();
      err ? reject(err) : resolve();
    };
    const timer = setTimeout(() => finish(), ms);
    const onAbort = () => finish(abortError());
    signal?.addEventListener('abort', onAbort, { once: true });
    detach = onJobVisible(() => finish());
  });
}

async function readJobOnce(job, signal) {
  let response;
  try {
    response = await fetch('/api/jobs/' + encodeURIComponent(job.jobId), {
      method: 'GET',
      headers: { 'x-job-token': job.jobToken },
      cache: 'no-store',
      signal,
    });
  } catch (error) {
    throwIfAborted(signal);
    const network = new Error('작업 상태를 확인하지 못했어요. 연결을 확인해 주세요.');
    network.retryable = true;
    throw network;
  }
  let body = null;
  try { body = await response.json(); } catch { body = null; }
  if (response.status === 404) { const e = new Error('작업 정보를 찾지 못했어요. 다시 요청해 주세요.'); e.fatal = true; throw e; }
  if (response.status === 503) {
    const e = new Error(typeof body?.error === 'string' && body.error.trim() ? body.error : '작업 저장소를 사용할 수 없어요. 다시 요청해 주세요.');
    if (body?.code === 'jobs_unavailable') e.fatal = true;
    if (!e.fatal) e.retryable = true;
    throw e;
  }
  if (!response.ok || !body || typeof body !== 'object') {
    const e = new Error('작업 상태를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    e.retryable = true;
    throw e;
  }
  if (body.status === 'done') return { status: 'done', result: body.result };
  if (body.status === 'error') return { status: 'error', error: typeof body.error === 'string' && body.error.trim() ? body.error : '요청을 처리하지 못했습니다. 다시 시도해 주세요.' };
  if (body.status === 'pending') return { status: 'pending', partial: typeof body.partial === 'string' ? body.partial : '' };
  const e = new Error('작업 상태를 확인하지 못했어요. 다시 요청해 주세요.');
  e.fatal = true;
  throw e;
}

// 한 번만 확인한다. 화면 복귀·마운트 시 기다림 없이 결과가 있는지 보는 데 쓴다.
export async function checkJob(job, { signal } = {}) {
  throwIfAborted(signal);
  try { return await readJobOnce(job, signal); }
  catch (error) {
    if (error?.name === 'AbortError') throw error;
    if (error?.fatal) return { status: 'error', error: error.message };
    return { status: 'pending', offline: true };
  }
}

// 완료될 때까지 폴링한다. 탭이 다시 보이면 기다리지 않고 즉시 한 번 더 확인한다.
export async function pollJob(job, { signal, intervalMs = POLL_MS, timeoutMs = POLL_TIMEOUT_MS, onPending, onProgress } = {}) {
  const deadline = Date.now() + timeoutMs;
  let failures = 0;
  let announced = false;
  for (;;) {
    throwIfAborted(signal);
    try {
      const state = await readJobOnce(job, signal);
      failures = 0;
      if (state.status === 'done') return state.result;
      if (state.status === 'error') { const failed = new Error(state.error); failed.fatal = true; throw failed; }
      if (!announced) { announced = true; onPending?.(); }
      if (state.partial) onProgress?.(state.partial);
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      if (error?.fatal) throw error;
      failures += 1;
      if (failures > 6) throw new Error('작업 상태를 확인하지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
    }
    if (Date.now() > deadline) throw new Error('처리가 예상보다 오래 걸리고 있어요. 잠시 후 다시 확인해 주세요.');
    await sleep(intervalMs, signal);
  }
}

// 이미 저장된 작업이 있으면 즉시 한 번 확인하고, 진행 중이면 폴링으로 이어받는다.
// 저장된 작업이 없으면 null.
export async function resumeJob(key, { signal, onPending, intervalMs = POLL_MS } = {}) {
  const job = readActiveJob(key);
  if (!job) return null;
  const first = await checkJob(job, { signal });
  if (first.status === 'done') { clearActiveJob(key); return { status: 'done', result: first.result, job }; }
  if (first.status === 'error') { clearActiveJob(key); return { status: 'error', error: first.error, job }; }
  try {
    const result = await pollJob(job, { signal, onPending, intervalMs });
    clearActiveJob(key);
    return { status: 'done', result, job };
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    clearActiveJob(key);
    return { status: 'error', error: error.message || '작업을 이어받지 못했어요. 다시 시도해 주세요.', job };
  }
}

// 요청을 보낸다. 서버가 Job으로 넘기면 저장하고 완료까지 기다리며, 동기로 답하면 그대로 돌려준다.
// 반환: { mode: 'sync', data } 또는 { mode: 'job', data, job }
export async function requestWithJob(key, body, { signal, meta = {}, options = {}, intervalMs = POLL_MS, onProgress } = {}) {
  const response = await aiRequest(body, signal, { ...options, jobMode: true });
  const info = response && response.__job;
  if (!info) return { mode: 'sync', data: response };
  const job = { jobId: info.jobId, jobToken: info.jobToken, startedAt: Date.now(), meta: { ...meta, kind: info.kind } };
  saveActiveJob(key, job);
  try {
    const result = await pollJob(job, { signal, intervalMs, onProgress });
    clearActiveJob(key);
    return { mode: 'job', data: result, job };
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    clearActiveJob(key);
    throw error;
  }
}

// 응답이 202(Job 접수)인지 판별한다.
export function isJobAccepted(value) {
  return !!(value && typeof value === 'object' && value.__job && isId(value.__job.jobId) && isToken(value.__job.jobToken));
}
