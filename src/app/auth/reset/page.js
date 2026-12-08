'use client';
// 비밀번호 재설정 메일로 돌아왔을 때 새 비밀번호를 정하는 화면.
import { useEffect, useState } from 'react';
import { supabase } from '../../supabase';
import { checkPassword } from '../../lib/account-id';

export default function ResetPassword() {
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const u = new URL(window.location.href);
        const code = u.searchParams.get('code');
        if (code) await supabase.auth.exchangeCodeForSession(code);
        const { data } = await supabase.auth.getSession();
        if (!live) return;
        setEmail(data?.session?.user?.email || '');
        setReady(!!data?.session);
      } catch {
        if (live) setReady(false);
      }
    })();
    return () => { live = false; };
  }, []);

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    const problem = checkPassword(password, email.split('@')[0]);
    if (problem) { setError(problem); return; }
    if (password !== again) { setError('비밀번호가 서로 달라요. 다시 확인해 주세요.'); return; }
    setBusy(true);
    setError('');
    try {
      const { error: failed } = await supabase.auth.updateUser({ password });
      if (failed) { setError('비밀번호를 바꾸지 못했어요. 메일 링크가 만료되었을 수 있으니 다시 요청해 주세요.'); return; }
      setDone(true);
      setPassword('');
      setAgain('');
    } catch {
      setError('연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return <main style={{ padding: '40px 20px', fontFamily: "'Noto Sans KR','Apple SD Gothic Neo',system-ui,sans-serif", maxWidth: 480, margin: 'auto', color: '#172438' }}>
    <h1 style={{ fontSize: 24, fontWeight: 900, margin: '0 0 10px' }}>새 비밀번호 정하기</h1>
    {done ? <>
      <p role="status" style={{ fontSize: 14.5 }}>비밀번호를 바꿨어요. 이제 새 비밀번호로 로그인할 수 있어요.</p>
      <a href="/" style={{ display: 'inline-block', marginTop: 12, padding: '12px 18px', borderRadius: 12, background: '#334e7d', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>홈으로 가서 로그인하기</a>
    </> : !ready ? <p role="status" style={{ fontSize: 14.5 }}>재설정 링크를 확인하고 있어요. 화면이 바뀌지 않으면 <a href="/">홈</a>에서 비밀번호를 다시 요청해 주세요.</p> : <>
      <p style={{ fontSize: 13, color: '#66748a', margin: '0 0 18px' }}>{email}</p>
      <form onSubmit={submit} noValidate>
        <label htmlFor="reset-pw" style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>새 비밀번호</label>
        <input id="reset-pw" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" maxLength={72} placeholder="영문+숫자 8자 이상" style={{ width: '100%', padding: '12px 14px', borderRadius: 12, border: '1px solid #cbd5e1', fontSize: 15 }} />
        <label htmlFor="reset-pw2" style={{ display: 'block', fontSize: 13, fontWeight: 700, margin: '14px 0 6px' }}>새 비밀번호 확인</label>
        <input id="reset-pw2" type="password" value={again} onChange={e => setAgain(e.target.value)} autoComplete="new-password" maxLength={72} style={{ width: '100%', padding: '12px 14px', borderRadius: 12, border: '1px solid #cbd5e1', fontSize: 15 }} />
        {error && <p role="alert" style={{ color: '#b91c1c', fontSize: 13, margin: '10px 0 0' }}>{error}</p>}
        <button type="submit" disabled={busy} style={{ width: '100%', marginTop: 18, padding: '13px', borderRadius: 12, border: 0, background: '#334e7d', color: '#fff', fontSize: 15, fontWeight: 800, cursor: 'pointer' }}>{busy ? '바꾸는 중...' : '비밀번호 바꾸기'}</button>
      </form>
    </>}
  </main>;
}
