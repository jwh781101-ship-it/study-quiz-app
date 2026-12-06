'use client';
// 오늘 AI 사용량(남은 횟수)을 서버에서 받아 화면 여러 곳이 함께 쓴다.
import { supabase } from '../supabase';

let state = null;
let inflight = null;
let seq = 0;
const listeners = new Set();

export const getUsage = () => state;

function publish(next) {
  state = next;
  for (const listener of listeners) {
    try { listener(next); } catch {}
  }
}

export function subscribeUsage(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// 서버 응답을 화면용 값으로 바꾼다. 서버는 4분의 1회 단위로 세고, 화면은 '회'로 보여 준다.
export function describeUsage(raw) {
  if (raw && typeof raw === 'object' && raw.unlimited === true) return { plan: 'master', unlimited: true, total: null, remaining: null, exhausted: false };
  if (!raw || typeof raw !== 'object' || !Number.isFinite(raw.total) || !Number.isFinite(raw.remaining)) return null;
  const plan = raw.plan === 'guest' || raw.plan === 'premium' ? raw.plan : 'free';
  const remaining = Math.max(0, Math.min(raw.total, Math.floor(raw.remaining)));
  return { plan, total: raw.total, remaining, exhausted: remaining <= 0 };
}

export function usageText(info) {
  if (!info) return '';
  if (info.unlimited) return '마스터 AI 무제한';
  const label = info.plan === 'guest' ? '체험 AI' : '오늘 AI';
  if (info.exhausted) return label + ' 오늘 한도 도달';
  return label + ' ' + info.remaining + '/' + info.total + '회 남음';
}

// force: 로그인·로그아웃으로 계정이 바뀐 직후에는 진행 중인 이전 계정의 요청을 재사용하지 않고 새로 읽는다(오래된 응답은 버린다).
export function refreshUsage(force = false) {
  if (typeof window === 'undefined') return Promise.resolve(state);
  if (inflight && !force) return inflight;
  const mine = ++seq;
  const run = (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const headers = { 'Cache-Control': 'no-cache' };
      if (data?.session?.access_token) headers.Authorization = 'Bearer ' + data.session.access_token;
      const response = await fetch('/api/usage', { headers, cache: 'no-store' });
      if (!response.ok) return state;
      const info = describeUsage(await response.json());
      if (info && mine === seq) publish(info);
    } catch {}
    return state;
  })().finally(() => { if (inflight === run) inflight = null; });
  inflight = run;
  return run;
}

// AI 요청이 끝난 뒤에 부른다. 서버가 기록을 마칠 시간을 잠깐 두고 다시 읽는다.
if (typeof window !== 'undefined') window.addEventListener('ai-usage-changed', () => usageChanged());
export function usageChanged() {
  if (typeof window === 'undefined') return;
  setTimeout(() => { refreshUsage(); }, 400);
}
