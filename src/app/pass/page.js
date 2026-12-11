'use client';
// 이용권 안내. 가격과 크레딧을 미리 보여 주고, 결제(스토어 인앱 결제)가 연결되면 이 화면에서 산다.
// 지금은 결제 버튼을 열지 않고 준비 상태만 알린다(앱 안에서 결제 수단을 직접 받지 않는다).
import { useEffect, useState } from 'react';
import { supabase } from '../supabase';

const won = value => Number(value || 0).toLocaleString('ko-KR') + '원';

export default function PassPage() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data?.session?.access_token;
        if (!token) { if (live) setStatus({ signedOut: true }); return; }
        const response = await fetch('/api/purchase/status', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
        const body = await response.json().catch(() => ({}));
        if (!live) return;
        if (!response.ok) { setError(typeof body.error === 'string' ? body.error : '이용권 상태를 확인하지 못했어요.'); return; }
        setStatus(body);
      } catch {
        if (live) setError('연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    })();
    return () => { live = false; };
  }, []);

  const products = status?.products || [
    { id: 'aitestu_pass_7d', label: '7일 이용권', days: 7, credits: 40, price: 2900 },
    { id: 'aitestu_pass_30d', label: '30일 이용권', days: 30, credits: 80, price: 5900 },
    { id: 'aitestu_pass_90d', label: '90일 이용권(월 80크레딧)', days: 90, credits: 240, price: 14900 },
  ];

  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '40px 20px 80px', fontFamily: "'Noto Sans KR','Apple SD Gothic Neo',system-ui,sans-serif", color: '#172438', lineHeight: 1.7 }}>
      <a href="/" style={{ color: '#334e7d', fontWeight: 800, textDecoration: 'none' }}>← AI시험도우미 홈</a>
      <h1 style={{ fontSize: 26, fontWeight: 900, margin: '22px 0 6px' }}>이용권 안내</h1>
      <p style={{ margin: '0 0 22px', color: '#66748a', fontSize: 14 }}>이용권은 크레딧을 담은 기간권이에요. 문제 만들기·풀이·글 읽기는 1크레딧, 사진 문제 만들기·사진 풀이·사진 채점은 3크레딧이에요.</p>

      <div style={{ display: 'grid', gap: 12 }}>
        {products.map(product => (
          <section key={product.id} style={{ border: '1px solid #dce3ec', borderRadius: 16, padding: '16px 18px', background: '#fff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
              <b style={{ fontSize: 16 }}>{product.label}</b>
              <span style={{ fontSize: 18, fontWeight: 900, color: '#334e7d' }}>{won(product.price)}</span>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#526174' }}>{product.days}일 동안 {product.credits}크레딧 · 사진 채점 약 {Math.floor(product.credits / 3)}회 또는 텍스트 문제 {product.credits}세트</p>
          </section>
        ))}
      </div>

      <section style={{ marginTop: 22, border: '1px solid #e3e8f4', borderRadius: 16, padding: '16px 18px', background: '#f8fafc' }}>
        <b style={{ fontSize: 14 }}>결제 준비 상태</b>
        {status?.signedOut && <p style={{ margin: '8px 0 0', fontSize: 13, color: '#526174' }}>로그인하면 내 계정의 준비 상태를 확인할 수 있어요.</p>}
        {!status?.signedOut && !status && !error && <p style={{ margin: '8px 0 0', fontSize: 13, color: '#66748a' }}>확인하는 중...</p>}
        {error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: '#b91c1c' }}>{error}</p>}
        {status && !status.signedOut && <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: 13 }}>
          {(status.blockers || []).length === 0
            ? <li style={{ color: '#17665f', fontWeight: 700 }}>모든 준비가 끝났어요. 결제가 열리면 바로 살 수 있어요.</li>
            : (status.blockers || []).map(blocker => <li key={blocker} style={{ color: '#7a5c14' }}>{status.blockerText?.[blocker] || blocker}</li>)}
        </ul>}
        <p style={{ margin: '12px 0 0', fontSize: 12, color: '#66748a' }}>결제는 Google Play 인앱 결제로 열릴 예정이에요. 결제·청약철회·환불 조건은 <a href="/terms" style={{ color: '#334e7d' }}>이용약관</a>과 <a href="/privacy" style={{ color: '#334e7d' }}>개인정보처리방침</a>을 따라요.</p>
      </section>
    </main>
  );
}
