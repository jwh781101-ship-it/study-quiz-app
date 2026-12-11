'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../supabase';
import { clearLocalStudyData } from '../../lib/study-sync-client';
import { clearKeptSession } from '../../lib/session-keep';

// 웹에서 로그인한 이용자가 계정과 학습 기록을 바로 지울 수 있는 패널.
// 로그인하지 않은 방문자(스토어 심사자 포함)에게는 앱 안에서 지우는 방법을 안내한다.
const box = { border: '1px solid #dce3ec', background: '#f8fafc', borderRadius: 14, padding: '16px 18px', fontSize: 14, margin: '18px 0', lineHeight: 1.7 };
const button = { minHeight: 44, padding: '10px 18px', borderRadius: 12, border: 0, background: '#c0392b', color: '#fff', fontSize: 15, fontWeight: 800, cursor: 'pointer' };
const buttonOff = { ...button, background: '#c9ced8', cursor: 'not-allowed' };
const secondary = { minHeight: 44, padding: '10px 18px', borderRadius: 12, border: '1px solid #c6d0dd', background: '#fff', color: '#334e7d', fontSize: 15, fontWeight: 700, cursor: 'pointer' };

function accountLabel(user) {
  const meta = user?.user_metadata || {};
  if (meta.login_type === 'id' && meta.username) return '아이디 계정: ' + meta.username;
  return user?.email ? '이메일: ' + user.email : '로그인 계정';
}

export default function DeleteAccountPanel() {
  const [state, setState] = useState('loading');
  const [label, setLabel] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const session = data?.session;
        if (!alive) return;
        if (session?.user) {
          setLabel(accountLabel(session.user));
          setState('ready');
        } else {
          setState('guest');
        }
      } catch {
        if (alive) setState('guest');
      }
    })();
    return () => { alive = false; };
  }, []);

  const remove = async () => {
    if (busy || !agreed) return;
    setBusy(true);
    setFailed('');
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) throw new Error('로그인이 풀렸습니다. 앱이나 웹에서 다시 로그인한 뒤 시도해 주세요.');
      const response = await fetch('/api/account', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
      let body = {};
      try { body = await response.json(); } catch { /* 본문이 없어도 상태 코드로 판단한다 */ }
      if (!response.ok || body?.ok !== true) {
        throw new Error(typeof body.error === 'string' && body.error ? body.error : '삭제 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
      }
      clearLocalStudyData();
      await clearKeptSession();
      try { await supabase.auth.signOut(); } catch { /* 이미 지운 계정이라 실패해도 넘어간다 */ }
      setAgreed(false);
      setNote('계정과 서버에 저장된 학습 기록을 삭제했습니다. 되돌릴 수 없습니다.');
      setState('done');
    } catch (error) {
      setFailed(error?.message || '삭제 요청을 처리하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  if (state === 'loading') {
    return <div style={box} aria-live="polite">로그인 상태를 확인하고 있습니다…</div>;
  }

  if (state === 'done') {
    return (
      <div style={{ ...box, borderColor: '#b7dfc4', background: '#f2fbf5' }} role="status">
        <b>삭제가 완료되었습니다.</b><br />{note}
      </div>
    );
  }

  if (state === 'guest') {
    return (
      <div style={box}>
        <b>지금 이 브라우저는 로그인되어 있지 않습니다.</b><br />
        웹에서 로그인하지 않았다면 아래 방법으로 삭제할 수 있습니다.
        <ul style={{ margin: '10px 0 0', paddingLeft: 20 }}>
          <li><b>앱에서 삭제:</b> AI시험도우미 앱 → <b>나의 공부 설정</b> → <b>회원탈퇴(계정 및 기록 삭제)</b></li>
          <li>
            <b>메일로 요청:</b> 가입에 쓴 아이디 또는 구글 이메일 주소와 “계정 삭제 요청”을 적어{' '}
            <a href="mailto:jwh781101@gmail.com?subject=%EA%B3%84%EC%A0%95%20%EB%B0%8F%20%EB%8D%B0%EC%9D%B4%ED%84%B0%20%EC%82%AD%EC%A0%9C%20%EC%9A%94%EC%B2%AD" style={{ color: '#334e7d' }}>jwh781101@gmail.com</a>으로 보내 주세요. 본인 확인 뒤 7일 안에 삭제하고 결과를 회신합니다.
          </li>
          <li>
            <b>웹에서 직접 삭제:</b>{' '}
            <a href="/" style={{ color: '#334e7d' }}>홈</a>에서 로그인한 뒤 이 페이지로 돌아오면 삭제 버튼이 나타납니다.
          </li>
        </ul>
      </div>
    );
  }

  return (
    <div style={box}>
      <b>로그인된 계정: {label}</b>
      <p style={{ margin: '10px 0' }}>
        아래 버튼을 누르면 이 계정과 서버에 저장된 학습 기록이 즉시 삭제됩니다. 삭제한 기록은 되살릴 수 없습니다.
      </p>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '0 0 12px', cursor: 'pointer' }}>
        <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} style={{ marginTop: 4, width: 18, height: 18 }} />
        <span>위 내용을 확인했고, 계정과 학습 기록이 삭제되는 것에 동의합니다.</span>
      </label>
      {failed && <p style={{ color: '#b3261e', margin: '0 0 10px' }} role="alert">{failed}</p>}
      <button type="button" style={agreed && !busy ? button : buttonOff} disabled={!agreed || busy} onClick={remove}>
        {busy ? '삭제하는 중…' : '계정과 학습 기록 삭제'}
      </button>
      <div style={{ marginTop: 10 }}>
        <button type="button" style={secondary} onClick={() => window.location.assign('/')}>삭제하지 않고 홈으로</button>
      </div>
    </div>
  );
}
