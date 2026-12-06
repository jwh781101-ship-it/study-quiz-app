// 로그인 유지 보강(브라우저 쪽). 기기 저장소가 지워진 뒤 앱을 켜도 서버가 보관한 쿠키로 로그인을 되살린다.
// 서버 쪽은 /api/session. 모든 호출은 실패해도 앱 동작을 막지 않는다.
let lastSaved = '';

export async function keepSession(session) {
  const token = session?.refresh_token;
  if (!token || !session?.access_token || token === lastSaved) return;
  lastSaved = token;
  try {
    const res = await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify({ action: 'save', refresh_token: token }),
    });
    if (!res.ok) lastSaved = '';
  } catch { lastSaved = ''; }
}

export async function clearKeptSession() {
  lastSaved = '';
  try { await fetch('/api/session', { method: 'DELETE', credentials: 'same-origin' }); } catch { /* 무시 */ }
}

// 기기에 로그인이 남아 있으면 그대로, 없으면 서버 쿠키로 복구한다. 이미 확인한 탭에서는 다시 묻지 않는다.
export async function restoreSession(supabase) {
  try {
    const { data } = await supabase.auth.getSession();
    if (data?.session) return data.session;
  } catch { return null; }
  try {
    if (sessionStorage.getItem('aistudy.restoreTried') === '1') return null;
    sessionStorage.setItem('aistudy.restoreTried', '1');
  } catch { /* 저장소를 못 써도 한 번은 시도한다 */ }
  try {
    const res = await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'restore' }),
    });
    if (!res.ok) return null;
    const out = await res.json();
    if (!out?.session?.access_token || !out?.session?.refresh_token) return null;
    const { data, error } = await supabase.auth.setSession({ access_token: out.session.access_token, refresh_token: out.session.refresh_token });
    if (error) return null;
    return data?.session || null;
  } catch { return null; }
}
