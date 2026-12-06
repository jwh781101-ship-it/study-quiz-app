'use client';
import { detectFromGray } from './layout';
// 사진 도구(브라우저 전용): 촬영 상태 점검, 스캔처럼 선명하게 보정, 문제 영역 자르기, 작은 사진 구역 확대.
// 모두 폰 안에서 처리하며 서버로는 사용자가 풀이를 요청한 사진만 보낸다.

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_CROP_BYTES = 1.4 * 1024 * 1024;

const abortError = () => new DOMException('Aborted', 'AbortError');
const throwIfAborted = signal => { if (signal?.aborted) throw abortError(); };
const yieldToBrowser = () => new Promise(resolve => setTimeout(resolve, 0));

export function loadImage(url, signal) {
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

// 사진 미리보기(data URL)를 Blob으로 바꿔 원본 파일이 없을 때도 같은 방식으로 자를 수 있게 한다.
export function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const meta = dataUrl.slice(5, comma);
  const type = meta.split(';')[0] || 'image/jpeg';
  const bin = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export function imageSourceBlob(image) {
  if (image?.source instanceof Blob && TYPES.includes(image.source.type)) return image.source;
  if (image?.preview) return dataUrlToBlob(image.preview);
  return null;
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

const dataBytes = data => (data.length - data.indexOf(',') - 1) * 3 / 4;

// ---------- 촬영 상태 점검 ----------
// 작은 크기로 줄인 사진에서 밝기·선명도(라플라시안 분산)를 재서 다시 찍는 게 좋은지 알려 준다.
export function measurePixels(data, w, h) {
  const gray = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const v = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray[p] = v; sum += v;
  }
  const mean = sum / (w * h);
  let ls = 0, lss = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const l = 4 * gray[p] - gray[p - 1] - gray[p + 1] - gray[p - w] - gray[p + w];
      ls += l; lss += l * l; n++;
    }
  }
  const lapVar = n ? lss / n - (ls / n) ** 2 : 0;
  return { mean, lapVar };
}

export function photoWarnings({ width, height, mean, lapVar }) {
  const out = [];
  const longest = Math.max(width, height);
  if (longest < 1000) out.push({ key: 'small', text: '사진 해상도가 낮아요(' + width + '×' + height + '). 글씨가 작으면 문제 하나씩 가까이서 찍거나 원본 사진으로 올려 주세요.' });
  if (mean < 115) out.push({ key: 'dark', text: '사진이 어두워요. 밝은 곳에서 그림자가 지지 않게 다시 찍으면 더 잘 읽어요.' });
  if (lapVar < 250) out.push({ key: 'blur', text: '사진이 흐려 보여요. 초점을 맞춰 다시 찍거나, 아래 영역 선택으로 문제만 크게 잘라 풀어 보세요.' });
  return out;
}

export async function analyzePhoto(file, signal) {
  if (!file || !TYPES.includes(file.type)) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url, signal);
    const W = img.naturalWidth, H = img.naturalHeight;
    const scale = Math.min(1, 720 / Math.max(W, H));
    const w = Math.max(8, Math.round(W * scale)), h = Math.max(8, Math.round(H * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const { mean, lapVar } = measurePixels(ctx.getImageData(0, 0, w, h).data, w, h);
    const result = { width: W, height: H, mean, lapVar };
    return { ...result, warnings: photoWarnings(result) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- 스캔처럼 선명하게 ----------
// 큰 칸마다 종이 바탕 밝기를 추정해 그림자·조명 얼룩을 나누어 없애고 글씨 대비를 조금 높인다. 색은 그대로 둔다.
export function backgroundGrid(data, w, h, cell) {
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
  const bg = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const x0 = gx * cell, y0 = gy * cell, x1 = Math.min(w, x0 + cell), y1 = Math.min(h, y0 + cell);
      const samples = [];
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const i = (y * w + x) * 4;
          samples.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        }
      }
      samples.sort((a, b) => a - b);
      bg[gy * gw + gx] = samples.length ? samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.85))] : 255;
    }
  }
  // 칸 경계가 보이지 않게 두 번 부드럽게 한다.
  for (let pass = 0; pass < 2; pass++) {
    const copy = bg.slice();
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        let s = 0, c = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const yy = gy + dy, xx = gx + dx;
          if (yy < 0 || yy >= gh || xx < 0 || xx >= gw) continue;
          s += copy[yy * gw + xx]; c++;
        }
        bg[gy * gw + gx] = s / c;
      }
    }
  }
  return { bg, gw, gh };
}

export function enhanceCanvas(canvas) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || w < 8 || h < 8) return canvas;
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  const cell = Math.max(16, Math.round(Math.max(w, h) / 36));
  const { bg, gw, gh } = backgroundGrid(d, w, h, cell);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(gh - 1, Math.max(0, y / cell - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(gw - 1, Math.max(0, x / cell - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(gw - 1, x0 + 1), tx = fx - x0;
      const b = (bg[y0 * gw + x0] * (1 - tx) + bg[y0 * gw + x1] * tx) * (1 - ty) + (bg[y1 * gw + x0] * (1 - tx) + bg[y1 * gw + x1] * tx) * ty;
      const k = 242 / Math.max(b, 60);
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let v = d[i + c] * k;
        v = (v - 128) * 1.1 + 128 - 6;
        d[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// ---------- 문제 영역 자르기 ----------
// rect는 0~1 비율({x, y, w, h}). 원본 파일의 해당 구역을 실제 해상도로 잘라 글자가 커지게 보낸다.
export async function cropFromBlob(blob, rect, { enhance = true, edge = 1800, maxUp = 3, signal } = {}) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url, signal);
    const W = img.naturalWidth, H = img.naturalHeight;
    const sx = Math.max(0, Math.min(W - 1, Math.round(rect.x * W)));
    const sy = Math.max(0, Math.min(H - 1, Math.round(rect.y * H)));
    const sw = Math.max(8, Math.min(W - sx, Math.round(rect.w * W)));
    const sh = Math.max(8, Math.min(H - sy, Math.round(rect.h * H)));
    let scale = Math.min(maxUp, edge / Math.max(sw, sh));
    let data = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      throwIfAborted(signal);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(8, Math.round(sw * scale));
      canvas.height = Math.max(8, Math.round(sh * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('사진을 처리할 수 없어요.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      if (enhance) enhanceCanvas(canvas);
      data = await canvasJpeg(canvas, 0.9);
      await yieldToBrowser();
      if (dataBytes(data) <= MAX_CROP_BYTES) break;
      scale *= 0.85;
    }
    return { preview: data, base64: data.split(',')[1], type: 'image/jpeg', crop: true, width: sw, height: sh };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 영역 여러 개를 골랐을 때: 영역마다 잘라 키운 뒤 위에서 아래로(고른 순서 그대로) 이어 붙여 사진 한 장으로 만든다. 영역 사이는 흰 띠와 회색 선으로 나눈다.
// 영역이 하나뿐이면 cropFromBlob 과 같다.
export async function cropManyFromBlob(blob, rects, { enhance = true, edge = 1800, maxUp = 3, signal } = {}) {
  const list = (Array.isArray(rects) ? rects : [rects]).filter(r => r && r.w > 0 && r.h > 0);
  if (list.length <= 1) return cropFromBlob(blob, list[0] || rects, { enhance, edge, maxUp, signal });
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url, signal);
    const W = img.naturalWidth, H = img.naturalHeight;
    const parts = [];
    for (const rect of list) {
      throwIfAborted(signal);
      const sx = Math.max(0, Math.min(W - 1, Math.round(rect.x * W)));
      const sy = Math.max(0, Math.min(H - 1, Math.round(rect.y * H)));
      const sw = Math.max(8, Math.min(W - sx, Math.round(rect.w * W)));
      const sh = Math.max(8, Math.min(H - sy, Math.round(rect.h * H)));
      const scale = Math.min(maxUp, edge / Math.max(sw, sh));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(8, Math.round(sw * scale));
      canvas.height = Math.max(8, Math.round(sh * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('사진을 처리할 수 없어요.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      if (enhance) enhanceCanvas(canvas);
      parts.push(canvas);
      await yieldToBrowser();
    }
    const gap = 36;
    const width = Math.max(...parts.map(p => p.width));
    const height = parts.reduce((s, p) => s + p.height, 0) + gap * (parts.length - 1);
    let shrink = Math.min(1, 6400 / height);
    let data = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      throwIfAborted(signal);
      const out = document.createElement('canvas');
      out.width = Math.max(8, Math.round(width * shrink));
      out.height = Math.max(8, Math.round(height * shrink));
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('사진을 처리할 수 없어요.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, out.width, out.height);
      let y = 0;
      parts.forEach((p, i) => {
        ctx.drawImage(p, 0, Math.round(y * shrink), Math.round(p.width * shrink), Math.round(p.height * shrink));
        y += p.height;
        if (i < parts.length - 1) {
          ctx.fillStyle = '#9aa3b2';
          ctx.fillRect(0, Math.round((y + gap / 2) * shrink), out.width, Math.max(1, Math.round(2 * shrink)));
          ctx.fillStyle = '#fff';
          y += gap;
        }
      });
      data = await canvasJpeg(out, 0.9);
      await yieldToBrowser();
      if (dataBytes(data) <= MAX_CROP_BYTES) break;
      shrink *= 0.85;
    }
    return { preview: data, base64: data.split(',')[1], type: 'image/jpeg', crop: true, width, height, count: parts.length };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- 작은 사진 구역 확대 ----------
// 원본 해상도가 낮아 기존 구역 확대가 건너뛰는 사진도, 구역을 잘라 키워 보내면 모델이 글자 하나에 더 많은 화소를 쓴다.
export async function enlargeTiles(file, { cols = 2, rows = 2, overlap = 0.12, edge = 1600, maxUp = 2.6, enhance = true, signal } = {}) {
  if (!file || !TYPES.includes(file.type)) return { tiles: [], reason: 'unsupported' };
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url, signal);
    const W = img.naturalWidth, H = img.naturalHeight;
    if (Math.max(W, H) < 400) return { tiles: [], reason: 'small', width: W, height: H };
    const stepX = W / cols, stepY = H / rows, padX = stepX * overlap / 2, padY = stepY * overlap / 2;
    const tiles = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = c === 0 ? 0 : Math.round(c * stepX - padX);
        const x1 = c === cols - 1 ? W : Math.round((c + 1) * stepX + padX);
        const y0 = r === 0 ? 0 : Math.round(r * stepY - padY);
        const y1 = r === rows - 1 ? H : Math.round((r + 1) * stepY + padY);
        const rect = { x: x0 / W, y: y0 / H, w: (x1 - x0) / W, h: (y1 - y0) / H };
        throwIfAborted(signal);
        const tile = await cropFromBlob(file, rect, { enhance, edge, maxUp, signal });
        tiles.push({ preview: tile.preview, base64: tile.base64, type: tile.type });
      }
    }
    return { tiles, width: W, height: H, enlarged: true };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 문제 영역 인식용 사진: 긴 변 1024px·JPEG로 줄인다. 640px로 줄이면 모델이 문제 번호 줄 위치를 몇 %씩 어긋나게 짚었다.
export async function thumbForLocate(blob, { edge = 1024, quality = 0.7 } = {}) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const s = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(8, Math.round(img.naturalWidth * s));
    canvas.height = Math.max(8, Math.round(img.naturalHeight * s));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('사진을 처리할 수 없어요.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = await canvasJpeg(canvas, quality);
    return { base64: data.split(',')[1], type: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 문제 영역을 폰 안에서 바로 찾는다(AI·서버 없음, 보통 0.1초 안). 읽는 순서대로 1부터 번호를 붙인다.
export async function detectBlocks(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const s = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const W = Math.max(40, Math.round(img.naturalWidth * s)), H = Math.max(40, Math.round(img.naturalHeight * s));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('사진을 처리할 수 없어요.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    const gray = new Float32Array(W * H);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return detectFromGray(gray, W, H).map((b, i) => ({ label: String(i + 1), ...b }));
  } finally {
    URL.revokeObjectURL(url);
  }
}
