// 시험지 사진에서 문제 덩어리를 찾는 순수 계산(화면 없이 테스트한다). 서버나 AI를 쓰지 않아 즉시 끝나고 비용이 없다.

// 지역 평균보다 확실히 어두운 점을 글씨로 본다(조명 얼룩에 강하다). gray: 0~255, 길이 W*H
export function inkFromGray(gray, W, H, ratio = 0.82, offset = 4, hard = 190) {
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 1; y <= H; y++) {
    let row = 0;
    for (let x = 1; x <= W; x++) { row += gray[(y - 1) * W + x - 1]; I[y * (W + 1) + x] = I[(y - 1) * (W + 1) + x] + row; }
  }
  const r = Math.max(8, Math.round(W / 28));
  const ink = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
      const sum = I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0];
      const mean = sum / ((y1 - y0) * (x1 - x0));
      const v = gray[y * W + x];
      ink[y * W + x] = (v < mean * ratio - offset && v < hard) ? 1 : 0;
    }
  }
  return ink;
}

// 표 테두리·밑줄·문제 틀 같은 긴 가로·세로 선을 지운다. 사진이 조금 기울어도 찾도록 이웃 줄(칸)까지 겹쳐서 이어진 길이를 잰다.
export function removeLongRuns(ink, W, H, fx = 0.42, fy = 0.28, hLines = null) {
  const maxX = Math.round(W * fx), maxY = Math.round(H * fy);
  const toClear = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const ya = Math.max(0, y - 1), yb = Math.min(H - 1, y + 1);
    let s = -1;
    for (let x = 0; x <= W; x++) {
      const v = x < W ? (ink[ya * W + x] | ink[y * W + x] | ink[yb * W + x]) : 0;
      if (v && s < 0) s = x;
      if (!v && s >= 0) {
        if (x - s > maxX) { if (hLines) hLines.push({ y, x0: s, x1: x - 1 }); for (let k = s; k < x; k++) { toClear[ya * W + k] = 1; toClear[y * W + k] = 1; toClear[yb * W + k] = 1; } }
        s = -1;
      }
    }
  }
  for (let x = 0; x < W; x++) {
    const xa = Math.max(0, x - 1), xb = Math.min(W - 1, x + 1);
    let s = -1;
    for (let y = 0; y <= H; y++) {
      const v = y < H ? (ink[y * W + xa] | ink[y * W + x] | ink[y * W + xb]) : 0;
      if (v && s < 0) s = y;
      if (!v && s >= 0) {
        if (y - s > maxY) for (let k = s; k < y; k++) { toClear[k * W + xa] = 1; toClear[k * W + x] = 1; toClear[k * W + xb] = 1; }
        s = -1;
      }
    }
  }
  for (let i = 0; i < ink.length; i++) if (toClear[i]) ink[i] = 0;
  return ink;
}

function median(a) { if (!a.length) return 0; const b = a.slice().sort((p, q) => p - q); return b[Math.floor(b.length / 2)]; }

// xa..xb 가로 범위 안에서 글씨 줄을 찾는다.
function findLines(ink, W, H, xa, xb, opts = {}) {
  const rw = xb - xa;
  const thr = Math.max(3, Math.round(rw * (opts.rowFrac ?? 0.035)));
  const rowInk = new Uint16Array(H);
  for (let y = 0; y < H; y++) { let c = 0; for (let x = xa; x < xb; x++) c += ink[y * W + x]; rowInk[y] = c; }
  const lines = [];
  let y = 0;
  while (y < H) {
    if (rowInk[y] < thr) { y++; continue; }
    let y0 = y, y1 = y, gap = 0;
    while (y < H && (rowInk[y] >= thr || gap <= 1)) { if (rowInk[y] >= thr) { y1 = y; gap = 0; } else gap++; y++; }
    if (y1 - y0 + 1 >= 3) {
      let x0 = xb, x1 = xa;
      for (let yy = y0; yy <= y1; yy++) for (let x = xa; x < xb; x++) if (ink[yy * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
      if (x1 >= x0) lines.push({ y0, y1, x0, x1 });
    }
  }
  return lines;
}

// 두 단으로 나뉜 시험지인지 본다: 가운데 근처에 글씨가 없는 세로 띠가 있고 양쪽에 글씨가 충분하면 그 띠의 가로 범위를 돌려준다.
export function findColumnGap(ink, W, H) {
  const col = new Uint32Array(W);
  let total = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ink[y * W + x]) { col[x]++; total++; }
  if (!total) return null;
  const lo = Math.round(W * 0.3), hi = Math.round(W * 0.7), quiet = Math.max(1, Math.round(H * 0.004));
  let best = null, s = -1;
  for (let x = lo; x <= hi + 1; x++) {
    const q = x <= hi && col[x] <= quiet;
    if (q && s < 0) s = x;
    if (!q && s >= 0) { if (x - s >= Math.round(W * 0.03) && (!best || x - s > best[1] - best[0])) best = [s, x]; s = -1; }
  }
  if (!best) return null;
  let left = 0, right = 0;
  for (let x = 0; x < best[0]; x++) left += col[x];
  for (let x = best[1]; x < W; x++) right += col[x];
  return left > total * 0.2 && right > total * 0.2 ? best : null;
}

function groupLines(lines, gapMax) {
  const blocks = [];
  let cur = null;
  for (const ln of lines) {
    if (cur && ln.y0 - cur.y1 <= gapMax) { cur.y1 = Math.max(cur.y1, ln.y1); cur.x0 = Math.min(cur.x0, ln.x0); cur.x1 = Math.max(cur.x1, ln.x1); cur.lines.push(ln); }
    else { cur = { y0: ln.y0, y1: ln.y1, x0: ln.x0, x1: ln.x1, lines: [ln] }; blocks.push(cur); }
  }
  return blocks;
}

// 줄 맨 앞 글자 덩어리(띄어쓰기 전까지)의 가로 폭. 문제 번호("5.", "12.")는 짧고, 일반 문장의 첫 낱말은 더 길다.
function leadWidth(ink, W, ln, lh) {
  const gapMin = Math.max(3, Math.round(lh * 0.45));
  let end = ln.x0, gap = 0;
  for (let x = ln.x0; x <= ln.x1; x++) {
    let has = false;
    for (let y = ln.y0; y <= ln.y1; y++) if (ink[y * W + x]) { has = true; break; }
    if (has) { end = x; gap = 0; } else { gap++; if (gap >= gapMin) break; }
  }
  return end - ln.x0 + 1;
}

// 문제 번호처럼 보이는 줄로 시작하는 덩어리만 새 문제로 보고, 나머지(그림 조각, 보기 상자 등)는 앞 문제에 붙인다.
function mergeByStarts(blocks, ink, W, lh, margin, hLines = []) {
  const covered = (y0, y1, bx0, bx1) => hLines.some(l => l.y >= y0 && l.y <= y1 && l.x0 <= bx0 + 8 && l.x1 >= bx1 - 8);
  const boxed = b => covered(b.y0 - lh * 2.6, b.y0 + 2, b.x0, b.x1) && covered(b.y1 - 2, b.y1 + lh * 2.6, b.x0, b.x1);
  const isStart = b => {
    if (boxed(b)) return false;
    const ln = b.lines[0];
    if (ln.x0 > margin + Math.max(6, Math.round(W * 0.03))) return false;
    const lw = leadWidth(ink, W, ln, lh);
    return lw >= lh * 0.6 && lw <= lh * 2.6;
  };
  const flags = blocks.map(isStart);
  if (flags.filter(Boolean).length < 2) return blocks;
  const out = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (flags[i] || !out.length) out.push({ ...b, lines: b.lines.slice() });
    else {
      const p = out[out.length - 1];
      p.y1 = Math.max(p.y1, b.y1); p.x0 = Math.min(p.x0, b.x0); p.x1 = Math.max(p.x1, b.x1); p.lines.push(...b.lines);
    }
  }
  return out;
}

export function segmentBlocks(ink, W, H, opts = {}) {
  const gapGate = opts.gap ?? 1.1;
  const cg = findColumnGap(ink, W, H);
  const regions = cg ? [[0, cg[0]], [cg[1], W]] : [[0, W]];
  const out = [];
  for (const [xa, xb] of regions) {
    const lines = findLines(ink, W, H, xa, xb, opts);
    if (!lines.length) continue;
    const lh = median(lines.map(l => l.y1 - l.y0 + 1));
    let blocks = groupLines(lines, Math.max(lh * gapGate, 6));
    if (opts.byNumber !== false) blocks = mergeByStarts(blocks, ink, W, lh, Math.min(...lines.map(l => l.x0)), opts.hLines || []);
    for (const b of blocks) out.push({ x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1, lines: b.lines.length, lh, first: b.lines[0] });
  }
  return out;
}

// 회색조 사진 한 장에서 문제 덩어리를 찾아 0~1 비율 사각형 목록으로 돌려준다(읽는 순서: 위→아래, 두 단이면 왼쪽 단 먼저).
export function detectFromGray(gray, W, H, opts = {}) {
  const ink = inkFromGray(gray, W, H);
  const mx = Math.round(W * 0.04), my = Math.round(H * 0.02);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < mx || x >= W - mx || y < my || y >= H - my) ink[y * W + x] = 0;
  const hLines = [];
  removeLongRuns(ink, W, H, 0.42, 0.28, hLines);
  const blocks = segmentBlocks(ink, W, H, { rowFrac: 0.035, gap: 1.1, hLines, ...opts });
  const padX = W * 0.012, padY = H * 0.006;
  const out = [];
  for (const b of blocks) {
    const x = Math.max(0, b.x - padX), y = Math.max(0, b.y - padY);
    const w = Math.min(W - x, b.w + padX * 2), h = Math.min(H - y, b.h + padY * 2);
    if (w < W * 0.08 || h < H * 0.025) continue;
    out.push({ x: Math.round(x / W * 1000) / 1000, y: Math.round(y / H * 1000) / 1000, w: Math.round(w / W * 1000) / 1000, h: Math.round(h / H * 1000) / 1000 });
  }
  return out.slice(0, 40);
}
