'use client';

import { useEffect } from 'react';

// 서비스 워커 등록. 정적 자산 캐시에만 쓰고 화면·API 응답은 건드리지 않는다(public/sw.js 참고).
// 등록이 실패해도 앱 동작은 그대로여야 하므로 조용히 넘어간다.
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return undefined;
    if (typeof window === 'undefined' || !window.isSecureContext) return undefined;
    if (!('serviceWorker' in navigator)) return undefined;

    let cancelled = false;
    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        // 새 워커가 준비되면 화면을 새로 고치지 않고 다음 방문부터 쓰게 둔다.
        if (reg?.update) reg.update().catch(() => {});
      } catch {
        /* 등록 실패는 무시한다(사생활 보호 모드·저장 공간 부족 등) */
      }
    };
    if (cancelled) return undefined;
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
    return () => { cancelled = true; };
  }, []);

  return null;
}
