// 출제·풀이·채점 버튼을 누른 뒤 진행 상태나 결과가 지금 스크롤 위치와 상관없이
// 바로 보이도록 화면을 옮긴다. 스크롤 이동은 한 곳에서만 정의해 흐름마다 달라지지 않게 한다.
export const PROGRESS_SCROLL_BLOCK = 'start';

function canUseMatchMedia(win) {
  return win && typeof win.matchMedia === 'function';
}

// 움직임을 줄이도록 설정한 사용자에게는 부드러운 이동 대신 즉시 이동한다.
export function progressScrollBehavior(win) {
  try {
    if (canUseMatchMedia(win) && win.matchMedia('(prefers-reduced-motion: reduce)')?.matches === true) return 'auto';
  } catch { /* matchMedia를 쓸 수 없으면 부드러운 이동을 쓴다 */ }
  return 'smooth';
}

// 대상 요소가 있으면 그 요소의 위쪽으로, 없으면 페이지 맨 위로 이동한다.
export function scrollToProgress(target, win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  if (!w) return false;
  const behavior = progressScrollBehavior(w);
  if (target && typeof target.scrollIntoView === 'function') {
    try {
      target.scrollIntoView({ behavior, block: PROGRESS_SCROLL_BLOCK });
      return true;
    } catch { /* 요소 이동이 실패하면 페이지 맨 위로 대체한다 */ }
  }
  if (typeof w.scrollTo === 'function') {
    try {
      w.scrollTo({ top: 0, left: 0, behavior });
      return true;
    } catch { return false; }
  }
  return false;
}

// 진행 카드가 화면에 자리 잡은 다음(레이아웃 반영 뒤) 이동하고, 정리 함수로 예약을 취소한다.
export function scheduleProgressScroll(target, win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  if (w && typeof w.requestAnimationFrame === 'function' && typeof w.cancelAnimationFrame === 'function') {
    let inner = null;
    const outer = w.requestAnimationFrame(() => { inner = w.requestAnimationFrame(() => scrollToProgress(target, w)); });
    return () => {
      try { w.cancelAnimationFrame(outer); } catch { /* 이미 실행됨 */ }
      try { if (inner !== null) w.cancelAnimationFrame(inner); } catch { /* 이미 실행됨 */ }
    };
  }
  scrollToProgress(target, w);
  return () => {};
}
