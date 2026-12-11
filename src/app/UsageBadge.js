'use client';
// 오늘 AI 남은 크레딧 표시. 홈 위쪽·문제 풀이·사진 채점·영어 학습 화면에서 함께 쓴다.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getUsage, refreshUsage, subscribeUsage, usageText } from './lib/usage-client';

export function useUsage() {
  const [info, setInfo] = useState(getUsage());
  useEffect(() => {
    const off = subscribeUsage(setInfo);
    refreshUsage();
    const onVisible = () => { if (document.visibilityState === 'visible') refreshUsage(); };
    document.addEventListener('visibilitychange', onVisible);
    // 로그인·로그아웃으로 계정이 바뀌면 한도도 바뀐다.
    const { data } = supabase.auth.onAuthStateChange(() => { refreshUsage(true); });
    return () => { off(); document.removeEventListener('visibilitychange', onVisible); data.subscription.unsubscribe(); };
  }, []);
  return info;
}

export default function UsageBadge({ style }) {
  const info = useUsage();
  if (!info) return null;
  const low = !info.unlimited && (info.exhausted || info.remaining <= 1);
  return <span className="usage-badge" role="status" aria-live="polite" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 28, padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', background: low ? '#fef2f2' : '#eef2ff', color: low ? '#b91c1c' : '#3b4fc4', border: '1px solid ' + (low ? '#fecaca' : '#d6dcff'), ...style }}>{usageText(info)}</span>;
}

// 설정 화면용 자세한 안내.
export function UsageDetail() {
  const info = useUsage();
  if (!info) return null;
  if (info.unlimited) return <p className="muted" style={{ margin: '12px 0 0' }}><b>오늘의 AI 사용</b> · 마스터 계정이라 크레딧 제한이 없어요.</p>;
  const photo = info.photo ? ' 사진 요청은 오늘 ' + info.photo.used + '/' + info.photo.limit + '회 썼어요.' : '';
  const pass = info.period === 'pass'
    ? '이용권 잔액 ' + info.remaining + '크레딧이 남았어요.' + (info.expiresAt ? ' (만료 ' + new Date(info.expiresAt).toLocaleDateString('ko-KR') + ')' : '') + ' 하루 안전 상한 30크레딧 안에서 쓸 수 있어요.'
    : (info.exhausted ? '오늘 크레딧을 모두 썼어요. 내일 오전 0시에 다시 채워져요.' : '오늘 ' + info.total + '크레딧 중 ' + info.remaining + '크레딧이 남았어요. 내일 오전 0시에 다시 채워져요.');
  return <div style={{ margin: '12px 0 0' }}>
    <p className="muted" style={{ margin: '0 0 6px' }}><b>{info.period === 'pass' ? '이용권 사용' : '오늘의 AI 사용'}</b> · {pass}{photo}</p>
    <p className="muted" style={{ margin: 0, fontSize: 13 }}>문제 만들기·풀이·글 읽기는 1크레딧, 사진 문제 만들기·사진 풀이·사진 채점은 3크레딧, 주관식 답 채점은 4분의 1크레딧으로 세요. 끝까지 완료됐을 때만 차감되고, 실패하거나 취소하면 차감되지 않아요. 영어 학습은 미리 만든 자료를 쓰면 크레딧을 쓰지 않고, AI로 새로 만들 때만 1크레딧을 써요.{info.plan === 'guest' ? ' 로그인하면 하루 20크레딧을 받고, 학습 기록도 계정에 저장돼 폰·PC에서 이어져요.' : ''}</p>
    {(info.exhausted || info.photoExhausted) && <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}><a href="/pass" style={{ color: '#334e7d', fontWeight: 700 }}>이용권 안내 보기</a> · 기간 이용권을 등록하면 사진 10회·30크레딧까지 더 쓸 수 있어요.</p>}
  </div>;
}
