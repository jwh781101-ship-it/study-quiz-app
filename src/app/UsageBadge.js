'use client';
// 오늘 AI 남은 횟수 표시. 홈 위쪽·문제 풀이·사진 채점·영어 학습 화면에서 함께 쓴다.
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
  if (info.unlimited) return <p className="muted" style={{ margin: '12px 0 0' }}><b>오늘의 AI 사용</b> · 마스터 계정이라 횟수 제한이 없어요.</p>;
  return <div style={{ margin: '12px 0 0' }}>
    <p className="muted" style={{ margin: '0 0 6px' }}><b>오늘의 AI 사용</b> · {info.exhausted ? '한도에 도달했어요. 내일 오전 0시에 초기화돼요.' : '하루 ' + info.total + '회 중 ' + info.remaining + '회 남았어요. 내일 오전 0시에 초기화돼요.'}</p>
    <p className="muted" style={{ margin: 0, fontSize: 13 }}>문제 만들기·문제 풀이·사진 채점은 1회, 주관식 답 채점은 4분의 1회로 세요. 끝까지 완료됐을 때만 차감되고, 실패하거나 취소하면 차감되지 않아요. 영어 학습은 미리 만든 자료라 사용 횟수를 쓰지 않아요.{info.plan === 'guest' ? ' 로그인하면 학습 기록이 계정에 저장돼 폰·PC에서 이어져요.' : ''}</p>
  </div>;
}
