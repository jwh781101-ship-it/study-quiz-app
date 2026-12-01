// 흐려서 못 읽은 문제를 원본 사진에서 구역별로 잘라 확대해 다시 풀 때 쓰는 순수 계산.
// 브라우저 화면 처리(zoom-client.js)와 분리해 두어 테스트할 수 있게 한다.

// 모델은 이미지를 긴 변 약 1,600px 안팎으로 줄여 읽는다. 구역 하나를 이 크기로 보내야 글자가 커진다.
export const ZOOM_EDGE = 1600;
// 다시 풀기에 쓸 구역 사진은 최대 4장(한 장짜리 사진은 2x2, 두 장이면 각각 위·아래).
export const MAX_ZOOM_SOURCES = 2;

// 원본의 긴 변이 이 기준보다 작으면 구역으로 나눠도 글자가 커지지 않는다(원래 해상도가 낮은 사진).
export function zoomWorthIt(width, height, edge = ZOOM_EDGE) {
  return Number.isFinite(width) && Number.isFinite(height) && Math.max(width, height) >= edge * 1.3;
}

// cols x rows 구역으로 나누되 안쪽 경계는 overlap 비율만큼 겹쳐, 경계에 걸친 글자가 잘리지 않게 한다.
export function tileRects(width, height, cols, rows, overlap = 0.12) {
  const w = Math.floor(width);
  const h = Math.floor(height);
  const stepX = w / cols;
  const stepY = h / rows;
  const padX = stepX * overlap / 2;
  const padY = stepY * overlap / 2;
  const rects = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = c === 0 ? 0 : Math.round(c * stepX - padX);
      const x1 = c === cols - 1 ? w : Math.round((c + 1) * stepX + padX);
      const y0 = r === 0 ? 0 : Math.round(r * stepY - padY);
      const y1 = r === rows - 1 ? h : Math.round((r + 1) * stepY + padY);
      rects.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
  }
  return rects;
}

// 사진 한 장이면 위·아래·좌·우 4구역, 두 장이면 각 사진을 위·아래 2구역으로 나눈다.
export function gridFor(sourceCount) {
  return sourceCount === 1 ? { cols: 2, rows: 2, label: '위·아래, 좌·우 4' } : { cols: 1, rows: 2, label: '위·아래 2' };
}
