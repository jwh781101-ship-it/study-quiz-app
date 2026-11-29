'use client';
import { useEffect } from 'react';
import { scheduleProgressScroll } from './progress-focus';

// 진행 중이거나 결과가 나온 순간(active가 false→true) 스크롤을 진행 화면으로 옮긴다.
// ref를 넘기면 그 요소 위쪽으로, 넘기지 않으면 페이지 맨 위로 이동한다.
export function useProgressScroll(active, ref) {
  useEffect(() => {
    if (!active) return undefined;
    return scheduleProgressScroll(ref ? ref.current : null);
  }, [active]);
}
