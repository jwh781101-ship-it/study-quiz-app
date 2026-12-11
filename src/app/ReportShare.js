'use client';
// 부모 리포트 공유 링크 만들기·복사·폐기. 링크에는 예측할 수 없는 토큰이 들어가고,
// 새로 만들면 이전 링크는 즉시 쓸 수 없다. 화면에는 방금 만든 링크만 보여 준다(서버는 해시만 저장).
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

async function authHeader() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  return token ? { Authorization: 'Bearer ' + token } : null;
}

export default function ReportShare({ onMessage }) {
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    (async () => {
      const headers = await authHeader();
      if (!headers) return;
      try {
        const response = await fetch('/api/report/token', { headers, cache: 'no-store' });
        const body = await response.json().catch(() => ({}));
        if (live && response.ok) setStatus(body);
      } catch {}
    })();
    return () => { live = false; };
  }, []);

  const call = async (method) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const headers = await authHeader();
      if (!headers) { setError('로그인이 만료되었습니다. 다시 로그인해 주세요.'); return; }
      const response = await fetch('/api/report/token', { method, headers: { ...headers, 'Content-Type': 'application/json' }, body: method === 'POST' ? '{}' : undefined });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { setError(typeof body.error === 'string' ? body.error : '처리하지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
      if (method === 'POST') {
        setLink(body.url);
        setStatus({ available: true, active: true, expiresAt: body.expiresAt });
        onMessage?.('부모 리포트 링크를 만들었어요. 이전 링크는 사용할 수 없어요.');
      } else {
        setLink('');
        setStatus({ available: true, active: false });
        onMessage?.('부모 리포트 링크를 폐기했어요.');
      }
    } catch {
      setError('연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(link); onMessage?.('리포트 링크를 복사했어요.'); return; }
      setError(link);
    } catch {
      setError(link);
    }
  };

  return <div>
    <p className="muted" style={{ margin: '0 0 10px' }}>
      이번 주 학습량·정답률·약한 단원을 학부모님이 볼 수 있는 읽기 전용 페이지예요. 링크를 받은 사람은 로그인 없이 열 수 있고,
      새 링크를 만들면 이전 링크는 바로 쓸 수 없어요.
    </p>
    {status && !status.available && <p className="muted" style={{ margin: '0 0 10px' }}>리포트 저장소가 아직 준비되지 않았어요. 서버 설정이 끝나면 만들 수 있어요.</p>}
    {status?.active && !link && <p className="muted" style={{ margin: '0 0 10px' }}>사용 중인 링크가 있어요{status.expiresAt ? ' (만료 ' + new Date(status.expiresAt).toLocaleDateString('ko-KR') + ')' : ''}. 링크를 다시 보려면 새로 만들어 주세요.</p>}
    {link && <div className="notice" role="status" style={{ wordBreak: 'break-all', marginBottom: 10 }}>{link}</div>}
    {error && <p className="error" role="alert" style={{ wordBreak: 'break-all' }}>{error}</p>}
    <div className="row">
      <button className="secondary" onClick={() => call('POST')} disabled={busy || status?.available === false}>{busy ? '만드는 중...' : status?.active ? '새 링크 만들기' : '리포트 링크 만들기'}</button>
      {link && <button className="secondary" onClick={copy}>링크 복사</button>}
      {status?.active && <button className="secondary" onClick={() => call('DELETE')} disabled={busy}>링크 폐기</button>}
    </div>
  </div>;
}
