// 로그인 유지(브라우저 쪽).
// 폰의 기기 저장소(localStorage)는 지워질 수 있고(사파리 저장소 정리, 홈 화면 앱 재설치, 저장 공간 부족),
// 앱이 백그라운드에 있는 동안 갱신이 실패하면 기기에는 만료된 열쇠만 남는다. 그때마다 다시 로그인하지 않도록,
// 서버가 HttpOnly 쿠키로 갱신 열쇠를 한 벌 더 보관하고(/api/session), 앱을 켤 때·화면으로 돌아올 때·
// 토큰이 갱신될 때마다 그 쿠키를 지금 열쇠로 맞춰 둔다.
// 모든 호출은 실패해도 앱 동작을 막지 않는다.
const KEEP_TRIED = 'aistudy.restoreTried';
// 콜드 스타트·비행기 모드에서 막 돌아온 순간처럼 일시적인 실패는 곧바로 '로그인 없음'으로 단정하지 않고 한 번 더 기다린다.
const RETRY_DELAYS = [400, 1500];

let lastSaved = ''; // 이 화면에서 서버에 보관한 갱신 열쇠
let deliberate = false; // 사용자가 직접 로그아웃했는지(되살리면 안 되는 경우)

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function triedRestore() {
  try { return sessionStorage.getItem(KEEP_TRIED) === '1'; } catch { return false; }
}
function markTried() {
  try { sessionStorage.setItem(KEEP_TRIED, '1'); } catch { /* 저장소를 못 써도 복구는 시도한다 */ }
}
export function resetRestoreTried() {
  try { sessionStorage.removeItem(KEEP_TRIED); } catch { /* 무시 */ }
}

// 서버 쿠키에 지금 갱신 열쇠를 보관한다. 5xx·429·통신 실패는 한 번 더 시도한다.
async function saveToServer(session, { keepalive = false } = {}, attempt = 0) {
  try {
    const res = await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify({ action: 'save', refresh_token: session.refresh_token }),
    });
    if (res.ok) return true;
    if (!keepalive && attempt === 0 && (res.status >= 500 || res.status === 429)) {
      await wait(RETRY_DELAYS[0]);
      return saveToServer(session, {}, attempt + 1);
    }
    return false;
  } catch {
    if (!keepalive && attempt === 0) {
      await wait(RETRY_DELAYS[0]);
      return saveToServer(session, {}, attempt + 1);
    }
    return false;
  }
}

// 로그인·토큰 갱신 때마다 서버 쿠키를 최신 열쇠로 바꾼다. 같은 열쇠는 다시 보내지 않는다.
export async function keepSession(session, options = {}) {
  const token = session?.refresh_token;
  if (!token || !session?.access_token) return false;
  if (token === lastSaved) return true;
  lastSaved = token;
  if (await saveToServer(session, options)) return true;
  lastSaved = ''; // 보관하지 못했으니 다음 기회(화면 복귀·다음 실행)에 다시 시도한다
  return false;
}

// 로그아웃·회원탈퇴 때 서버 쿠키를 지운다. 지운 뒤에는 되살리지 않는다.
export async function clearKeptSession() {
  deliberate = true;
  lastSaved = '';
  try { await fetch('/api/session', { method: 'DELETE', credentials: 'same-origin' }); } catch { /* 무시 */ }
}

// 서버 쿠키로 로그인을 되살린다.
// retry:true 면 "없다/폐기됐다"는 확실한 답이 아니라 통신 문제이므로 다음 기회에 다시 시도한다.
async function restoreFromCookie(supabase) {
  try {
    const res = await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'restore' }),
    });
    if (res.status >= 500 || res.status === 429) return { retry: true, session: null, reason: 'server' };
    if (!res.ok) return { retry: false, session: null, reason: 'denied' };
    let out = null;
    try { out = await res.json(); } catch { out = null; }
    const kept = out?.session;
    if (!kept?.access_token || !kept?.refresh_token) return { retry: false, session: null, reason: 'empty' };
    const { data, error } = await supabase.auth.setSession({ access_token: kept.access_token, refresh_token: kept.refresh_token });
    if (error) return { retry: false, session: null, reason: 'session' };
    lastSaved = kept.refresh_token; // 서버가 이미 쿠키를 새 열쇠로 바꿔 두었다
    return { retry: false, session: data?.session || null, reason: 'restored' };
  } catch {
    return { retry: true, session: null, reason: 'network' };
  }
}

// 기기에 로그인이 남아 있으면 그대로 쓰고(서버 쿠키도 최신으로 맞춘다), 없으면 서버 쿠키로 복구한다.
// 이미 이 탭에서 "쿠키도 없다"는 확실한 답을 받았으면 다시 묻지 않는다.
export async function restoreSession(supabase, options = {}) {
  const retries = Number.isFinite(options.retries) ? Math.max(0, Math.trunc(options.retries)) : RETRY_DELAYS.length;
  let local = null;
  try {
    const { data } = await supabase.auth.getSession();
    local = data?.session || null;
  } catch {
    local = null; // 통신 문제일 수 있으니 아래에서 서버 쿠키로 한 번 더 시도한다
  }
  if (local) {
    keepSession(local); // 다음 실행 때 쓸 서버 쿠키를 지금 열쇠로 맞춰 둔다(기다리지 않는다)
    return local;
  }
  if (triedRestore()) return null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const out = await restoreFromCookie(supabase);
    if (out.session) { markTried(); return out.session; }
    if (!out.retry) { markTried(); return null; } // 쿠키가 없거나 폐기됐다는 확실한 답
    if (attempt < retries) await wait(RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length - 1)]);
  }
  return null; // 일시적인 실패로 끝났다. 다음 기회에 다시 시도한다.
}

// 앱이 켜진 동안 로그인 상태를 지켜본다.
// - 처음에는 복구가 끝날 때까지 "로그인 안 됨"을 화면에 알리지 않는다(로그인 버튼이 깜빡이며 뜨지 않게).
// - 토큰 갱신 알림이 오면 서버 쿠키를 새 열쇠로 바꾼다.
// - 갱신이 실패해 로그아웃된 경우(사용자가 누른 로그아웃이 아니면) 서버 쿠키로 한 번 되살린다.
// - 화면으로 돌아오면 서버 쿠키를 다시 맞춘다(백그라운드에서 갱신만 되고 쿠키가 옛 열쇠로 남는 것 방지).
export function watchSession(supabase, onState) {
  let live = true;
  let settled = false;
  let recovering = false;
  let current = null;
  const report = user => { if (live) onState?.({ user: user || null, known: true }); };

  const recover = async () => {
    if (recovering || deliberate || !live) return;
    recovering = true;
    try {
      resetRestoreTried();
      const session = await restoreSession(supabase, { retries: 1 });
      if (!live) return;
      settled = true;
      current = session || null;
      report(session?.user);
    } finally {
      recovering = false;
    }
  };

  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (!live) return;
    if (session) {
      deliberate = false;
      settled = true;
      current = session;
      report(session.user);
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') keepSession(session);
      return;
    }
    current = null;
    // 만료·재사용 감지 같은 이유로 세션이 끊긴 경우: 화면을 로그아웃으로 바꾸기 전에 쿠키로 되살려 본다.
    if (event === 'SIGNED_OUT' && settled && !deliberate) { recover(); return; }
    if (!settled) return; // 복구가 끝나기 전의 '없음'은 무시한다
    report(null);
  });

  (async () => {
    const session = await restoreSession(supabase);
    if (!live) return;
    settled = true;
    current = session || null;
    report(session?.user);
  })();

  const onVisible = () => {
    if (!live) return;
    let state = 'visible';
    try { state = document.visibilityState; } catch { state = 'visible'; }
    if (state !== 'visible' || !current) return;
    keepSession(current);
  };
  // 앱을 닫는 순간에도 쿠키를 맞춰 둔다(keepalive 로 요청이 살아남는다).
  const onHide = () => { if (live && current) keepSession(current, { keepalive: true }); };
  try {
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pagehide', onHide);
  } catch { /* 무시 */ }

  return {
    stop() {
      live = false;
      try { data?.subscription?.unsubscribe?.(); } catch { /* 무시 */ }
      try {
        document.removeEventListener('visibilitychange', onVisible);
        window.removeEventListener('pagehide', onHide);
      } catch { /* 무시 */ }
    },
  };
}
