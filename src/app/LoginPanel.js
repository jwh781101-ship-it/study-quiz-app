'use client';
// 로그인 방법 선택: 구글 또는 '아이디 + 비밀번호'(이메일이 없는 학생·일반 사용자용).
import { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { checkUsername, checkPassword, normalizeUsername, usernameToEmail, isIdAccountEmail } from './lib/account-id';

const box = { marginTop: 14, paddingTop: 14, borderTop: '1px solid #e3e8f4' };
const tabRow = { display: 'flex', gap: 8, marginBottom: 12 };

export function LoginPanel({ onMessage }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const google = () => {
    supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/auth/callback', queryParams: { prompt: 'select_account' } } })
      .then(({ error: failed }) => { if (failed) onMessage('로그인하지 못했어요. 다시 시도해 주세요.'); })
      .catch(() => onMessage('로그인하지 못했어요. 다시 시도해 주세요.'));
  };

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    setError('');
    const name = normalizeUsername(username);
    const nameProblem = checkUsername(name);
    if (nameProblem) { setError(nameProblem); return; }
    if (mode === 'signup') {
      const passwordProblem = checkPassword(password, name);
      if (passwordProblem) { setError(passwordProblem); return; }
      if (password !== again) { setError('비밀번호가 서로 달라요. 다시 확인해 주세요.'); return; }
    } else if (!password) { setError('비밀번호를 입력해 주세요.'); return; }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const response = await fetch('/api/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: name, password }) });
        let body = {};
        try { body = await response.json(); } catch {}
        if (!response.ok) { setError(typeof body.error === 'string' ? body.error : '가입하지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
      }
      const { error: failed } = await supabase.auth.signInWithPassword({ email: usernameToEmail(name), password });
      if (failed) {
        setError(mode === 'signup' ? '가입은 됐지만 로그인하지 못했어요. 로그인 탭에서 다시 시도해 주세요.' : '아이디나 비밀번호가 맞지 않아요.');
        return;
      }
      setPassword('');
      setAgain('');
      onMessage(mode === 'signup' ? '가입했어요. 이제 어느 기기에서든 이 아이디로 로그인하면 기록이 이어져요.' : '로그인했어요.');
    } catch {
      setError('연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return <div>
    <button className="secondary" onClick={google}>Google로 로그인</button>
    <div style={box}>
      <p className="muted" style={{ margin: '0 0 10px', fontWeight: 700 }}>구글 계정이 없어도 괜찮아요 · 아이디로 로그인</p>
      <div style={tabRow} role="tablist" aria-label="아이디 로그인 방식">
        <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'primary' : 'secondary'} onClick={() => { setMode('login'); setError(''); }}>로그인</button>
        <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'primary' : 'secondary'} onClick={() => { setMode('signup'); setError(''); }}>아이디 만들기</button>
      </div>
      <form onSubmit={submit} noValidate>
        <div className="field"><label htmlFor="login-id">아이디</label><input className="input" id="login-id" value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} placeholder="영문 소문자·숫자·_ 4~20자" /></div>
        <div className="field"><label htmlFor="login-pw">비밀번호</label><input className="input" id="login-pw" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} maxLength={72} placeholder={mode === 'signup' ? '영문+숫자 8자 이상' : '비밀번호'} /></div>
        {mode === 'signup' && <div className="field"><label htmlFor="login-pw2">비밀번호 확인</label><input className="input" id="login-pw2" type="password" value={again} onChange={e => setAgain(e.target.value)} autoComplete="new-password" maxLength={72} placeholder="비밀번호를 한 번 더" /></div>}
        {mode === 'signup' && <p className="muted" style={{ margin: '6px 0' }}>이메일 없이 만들 수 있어요. 대신 <b>비밀번호를 잊으면 찾을 수 없으니</b> 꼭 기억해 두세요. 가입하면 <a href="/terms">이용약관</a>과 <a href="/privacy">개인정보처리방침</a>을 확인한 것으로 봐요.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={busy} style={{ marginTop: 10 }}>{busy ? '잠시만요...' : mode === 'signup' ? '아이디 만들고 시작하기' : '로그인'}</button>
      </form>
    </div>
  </div>;
}

// 아이디 계정(이메일 없음)에서만 보이는 비밀번호 변경.
export function PasswordChange({ user, onMessage }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user || !isIdAccountEmail(user.email)) return null;

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    const name = user.email.split('@')[0];
    const problem = checkPassword(password, name);
    if (problem) { setError(problem); return; }
    if (password !== again) { setError('비밀번호가 서로 달라요. 다시 확인해 주세요.'); return; }
    setBusy(true);
    setError('');
    try {
      const { error: failed } = await supabase.auth.updateUser({ password });
      if (failed) { setError('비밀번호를 바꾸지 못했어요. 다시 로그인한 뒤 시도해 주세요.'); return; }
      setPassword('');
      setAgain('');
      setOpen(false);
      onMessage('비밀번호를 바꿨어요.');
    } catch {
      setError('연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <button className="secondary" style={{ marginTop: 10 }} onClick={() => setOpen(true)}>비밀번호 변경</button>;
  return <form onSubmit={submit} noValidate style={{ marginTop: 12 }}>
    <div className="field"><label htmlFor="new-pw">새 비밀번호</label><input className="input" id="new-pw" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" maxLength={72} placeholder="영문+숫자 8자 이상" /></div>
    <div className="field"><label htmlFor="new-pw2">새 비밀번호 확인</label><input className="input" id="new-pw2" type="password" value={again} onChange={e => setAgain(e.target.value)} autoComplete="new-password" maxLength={72} /></div>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="row" style={{ marginTop: 10 }}><button className="primary" type="submit" disabled={busy}>{busy ? '바꾸는 중...' : '비밀번호 바꾸기'}</button><button className="secondary" type="button" disabled={busy} onClick={() => { setOpen(false); setError(''); }}>취소</button></div>
  </form>;
}

// 아이디 계정에 구글 계정을 연결해 둔다. 비밀번호를 잊어도 구글로 같은 계정에 들어올 수 있고,
// 유료 결제 전에 필요한 '복구 수단'이 된다. 이미 다른 계정으로 쓰이는 구글 계정은 연결할 수 없다.
export function LinkGoogle({ user, onMessage }) {
  const [identities, setIdentities] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user || !isIdAccountEmail(user.email)) return;
    let live = true;
    supabase.auth.getUserIdentities()
      .then(({ data }) => { if (live) setIdentities(Array.isArray(data?.identities) ? data.identities : []); })
      .catch(() => { if (live) setIdentities([]); });
    return () => { live = false; };
  }, [user?.id]);
  if (!user || !isIdAccountEmail(user.email) || identities === null) return null;
  const google = identities.find(item => item.provider === 'google');

  const link = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.linkIdentity({ provider: 'google', options: { redirectTo: window.location.origin + '/auth/callback', queryParams: { prompt: 'select_account' } } });
      if (error) {
        onMessage(/already|exists/i.test(error.message || '') ? '이 구글 계정은 이미 다른 계정으로 쓰이고 있어서 연결할 수 없어요.' : '구글 계정을 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
        setBusy(false);
      }
    } catch {
      onMessage('구글 계정을 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
      setBusy(false);
    }
  };

  if (google) {
    const mail = google.identity_data?.email;
    return <p className="muted" style={{ marginTop: 12 }}>복구용 구글 계정이 연결돼 있어요{mail ? ' (' + mail + ')' : ''}. 비밀번호를 잊으면 Google로 로그인하면 같은 기록으로 들어와요.</p>;
  }
  return <div style={{ marginTop: 12 }}>
    <p className="muted" style={{ margin: '0 0 8px' }}>복구용 계정이 없어요. 구글 계정을 연결해 두면 비밀번호를 잊어도 같은 기록으로 로그인할 수 있어요.</p>
    <button className="secondary" onClick={link} disabled={busy}>{busy ? '구글로 이동하는 중...' : 'Google 계정 연결하기'}</button>
  </div>;
}