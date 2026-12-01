'use client';
// 원본 사진 파일에서 구역별 확대 사진을 만든다(브라우저 전용). 원본을 줄인 사진을 다시 키우는 것이 아니라
// 원본의 해당 구역을 잘라 보내므로 작은 글자가 실제로 더 선명해진다.
import { ZOOM_EDGE, tileRects, zoomWorthIt } from './zoom';

const MAX_OUTPUT = 560 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const abortError = () => new DOMException('Aborted', 'AbortError');
const throwIfAborted = signal => { if (signal?.aborted) throw abortError(); };
const yieldToBrowser = () => new Promise(resolve => setTimeout(resolve, 0));

function loadImage(url, signal) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = setTimeout(() => reject(new Error('사진을 불러오는 시간이 초과됐어요.')), 15000);
    const abort = () => { clearTimeout(timer); reject(abortError()); };
    signal?.addEventListener('abort', abort, { once: true });
    img.onload = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); resolve(img); };
    img.onerror = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); reject(new Error('사진을 읽을 수 없어요.')); };
    img.src = url;
  });
}

function canvasJpeg(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) { reject(new Error('사진을 처리할 수 없어요.')); return; }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('사진을 처리할 수 없어요.'));
      reader.readAsDataURL(blob);
    }, 'image/jpeg', quality);
  });
}

// 반환: { tiles: [{ preview, base64, type }], reason? }. 원본 해상도가 낮으면 tiles가 비고 reason이 'small'이다.
export async function zoomTiles(file, { cols = 2, rows = 2, overlap = 0.12, edge = ZOOM_EDGE, signal } = {}) {
  if (!file || !TYPES.includes(file.type)) return { tiles: [], reason: 'unsupported' };
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url, signal);
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (!zoomWorthIt(width, height, edge)) return { tiles: [], reason: 'small', width, height };
    const tiles = [];
    for (const rect of tileRects(width, height, cols, rows, overlap)) {
      throwIfAborted(signal);
      let scale = Math.min(1, edge / Math.max(rect.w, rect.h));
      let data = '';
      for (let attempt = 0; attempt < 12; attempt++) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(rect.w * scale));
        canvas.height = Math.max(1, Math.round(rect.h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('사진을 처리할 수 없어요.');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, canvas.width, canvas.height);
        data = await canvasJpeg(canvas, 0.88);
        await yieldToBrowser();
        if ((data.length - data.indexOf(',') - 1) * 3 / 4 <= MAX_OUTPUT) break;
        scale *= 0.9;
      }
      tiles.push({ preview: data, base64: data.split(',')[1], type: 'image/jpeg' });
    }
    return { tiles, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
