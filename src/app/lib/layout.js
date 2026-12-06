// 시험지 사진에서 문제 덩어리를 찾는 순수 계산(화면 없이 테스트한다). 서버나 AI를 쓰지 않아 즉시 끝나고 비용이 없다.
// 순서: 종이 영역 찾기 → 글씨 점 찾기 → 기울기 바로잡기 → 줄 → 덩어리 → 문제 번호로 시작하는 덩어리만 새 문제로 합치기.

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

// 책상·배경이 같이 찍힌 사진에서 종이(가장 밝고 넓은 면)의 가로세로 범위를 찾는다. 못 찾으면 사진 전체.
export function paperBounds(gray, W, H) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[Math.max(0, Math.min(255, gray[i] | 0))]++;
  let acc = 0, p80 = 255;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= gray.length * 0.8) { p80 = v; break; } }
  // 조명이 한쪽으로 어두워져도 종이로 남도록 기준을 낮게 잡고, 가장 밝은 줄·열의 절반 이상이 종이이면 종이로 본다.
  const th = p80 * 0.68;
  const rows = new Float32Array(H), cols = new Float32Array(W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (gray[y * W + x] >= th) { rows[y]++; cols[x]++; }
  const peak = (arr, n) => { const s = Array.from(arr).sort((p, q) => q - p); return Math.max(1, s[Math.floor(s.length * 0.1)] || 0, n * 0.05); };
  const first = (arr, lim) => { for (let i = 0; i < arr.length; i++) if (arr[i] >= lim) return i; return 0; };
  const last = (arr, lim) => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] >= lim) return i; return arr.length - 1; };
  const cl = peak(cols, H) * 0.6, rl = peak(rows, W) * 0.6;
  const x0 = first(cols, cl), x1 = last(cols, cl), y0 = first(rows, rl), y1 = last(rows, rl);
  if (x1 - x0 < W * 0.6 || y1 - y0 < H * 0.6) return { x0: 0, x1: W - 1, y0: 0, y1: H - 1 };
  // 조명 때문에 한쪽이 어두울 뿐인 종이를 책상으로 오인하지 않도록, 경계 바깥 띠가 안쪽 띠보다 확실히 어두운 쪽만 자른다.
  const strip = 12;
  const mean = (xa, xb, ya, yb) => { let s = 0, n = 0; for (let y = Math.max(0, ya); y < Math.min(H, yb); y++) for (let x = Math.max(0, xa); x < Math.min(W, xb); x++) { s += gray[y * W + x]; n++; } return n ? s / n : 255; };
  const dark = (o, i) => o <= i * 0.8;
  const out = { x0: 0, x1: W - 1, y0: 0, y1: H - 1 };
  if (x0 > strip && dark(mean(x0 - strip, x0, 0, H), mean(x0, x0 + strip, 0, H))) out.x0 = x0;
  if (x1 < W - 1 - strip && dark(mean(x1 + 1, x1 + 1 + strip, 0, H), mean(x1 - strip, x1, 0, H))) out.x1 = x1;
  if (y0 > strip && dark(mean(0, W, y0 - strip, y0), mean(0, W, y0, y0 + strip))) out.y0 = y0;
  if (y1 < H - 1 - strip && dark(mean(0, W, y1 + 1, y1 + 1 + strip), mean(0, W, y1 - strip, y1))) out.y1 = y1;
  return out;
}

// 사진이 조금 기울었는지 본다: 글씨 줄이 가장 또렷이 모이는 기울기(tan)를 -0.06~0.06 안에서 찾는다.
export function estimateSkew(ink, W, H, maxTan = 0.07, step = 0.005) {
  const pts = [];
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 2) if (ink[y * W + x]) pts.push(x, y);
  if (pts.length < 200) return 0;
  const score = t => {
    const off = t < 0 ? -t * W : 0;
    const cnt = new Float32Array(H + Math.ceil(Math.abs(t) * W) + 2);
    for (let i = 0; i < pts.length; i += 2) cnt[(pts[i + 1] + pts[i] * t + off) | 0]++;
    let s = 0;
    for (let i = 0; i < cnt.length; i++) s += cnt[i] * cnt[i];
    return s;
  };
  const base = score(0);
  let best = 0, bestScore = base;
  for (let t = -maxTan; t <= maxTan + 1e-9; t += step) {
    const s = score(t);
    if (s > bestScore) { bestScore = s; best = t; }
  }
  if (!(bestScore > base * 1.01)) return 0;
  // 정밀 탐색: 거친 결과 근처를 더 촘촘히
  for (let t = best - step; t <= best + step + 1e-9; t += step / 5) {
    const s = score(t);
    if (s > bestScore) { bestScore = s; best = t; }
  }
  return Math.round(best * 10000) / 10000;
}

// 사진을 가운데 기준으로 alpha(라디안, 시계 방향이 +)만큼 돌린 새 회색조 사진. 빈 곳은 fill 값(종이색)으로 채운다.
export function rotateGray(gray, W, H, alpha, fill = 255) {
  if (!alpha) return gray;
  const out = new Float32Array(W * H);
  const cx = (W - 1) / 2, cy = (H - 1) / 2, c = Math.cos(alpha), s = Math.sin(alpha);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx, dy = y - cy;
      const sx = cx + dx * c + dy * s, sy = cy - dx * s + dy * c;   // 원본 좌표 = 가운데 + R(-alpha)(목적 좌표 - 가운데)
      if (sx < 0 || sy < 0 || sx > W - 1 || sy > H - 1) { out[y * W + x] = fill; continue; }
      const x0 = sx | 0, y0 = sy | 0, x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), fx = sx - x0, fy = sy - y0;
      const a = gray[y0 * W + x0] * (1 - fx) + gray[y0 * W + x1] * fx, b = gray[y1 * W + x0] * (1 - fx) + gray[y1 * W + x1] * fx;
      out[y * W + x] = a * (1 - fy) + b * fy;
    }
  }
  return out;
}

// 긴 가로·세로 선을 찾아 지운다(표 테두리, 밑줄, 보기 상자). 사진이 조금 기울어도 이웃 줄까지 겹쳐 길이를 잰다.
export function removeLongRuns(ink, W, H, fx = 0.42, fy = 0.28, hLines = null, thick = 1) {
  const maxX = Math.round(W * fx), maxY = Math.round(H * fy);
  const toClear = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const ya = Math.max(0, y - thick), yb = Math.min(H - 1, y + thick);
    let s = -1;
    for (let x = 0; x <= W; x++) {
      let v = 0;
      if (x < W) for (let yy = ya; yy <= yb; yy++) if (ink[yy * W + x]) { v = 1; break; }
      if (v && s < 0) s = x;
      if (!v && s >= 0) {
        if (x - s > maxX) { if (hLines) hLines.push({ y, x0: s, x1: x - 1 }); for (let k = s; k < x; k++) for (let yy = ya; yy <= yb; yy++) toClear[yy * W + k] = 1; }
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

// 얇고 긴 가로선(보기 상자 테두리 등)을 행별 먹 개수의 뾰족한 봉우리로 찾는다. 흐리거나 살짝 휘어 끊겨도 개수로 잡힌다.
export function thinLineRows(light, W, H, minFrac = 0.2) {
  const cnt = new Uint16Array(H), x0s = new Int32Array(H).fill(W), x1s = new Int32Array(H).fill(-1);
  for (let y = 0; y < H; y++) { let c = 0; for (let x = 0; x < W; x++) if (light[y * W + x]) { c++; if (x < x0s[y]) x0s[y] = x; if (x > x1s[y]) x1s[y] = x; } cnt[y] = c; }
  const out = [];
  const th = W * minFrac;
  for (let y = 3; y < H - 3; y++) {
    if (cnt[y] < th) continue;
    // 위아래 3칸 밖의 줄보다 확실히 두드러지고(얇은 선), 이웃 두 칸 중 한 곳보다 크거나 같으면 봉우리
    if (cnt[y] < cnt[y - 1] || cnt[y] < cnt[y + 1]) continue;
    if (Math.max(cnt[y - 3], cnt[y + 3]) > cnt[y] * 0.6) continue;
    out.push({ y, x0: x0s[y], x1: x1s[y], count: cnt[y] });
  }
  return out;
}

function median(a) { if (!a.length) return 0; const b = a.slice().sort((p, q) => p - q); return b[Math.floor(b.length / 2)]; }

function colAny(ink, W, y0, y1, x) { for (let y = y0; y <= y1; y++) if (ink[y * W + x]) return true; return false; }

// xa..xb 가로 범위 안에서 글씨 줄을 찾는다.
function findLines(ink, W, H, xa, xb, opts = {}) {
  const rw = xb - xa;
  const rowInk = new Uint16Array(H);
  for (let y = 0; y < H; y++) { let c = 0; for (let x = xa; x < xb; x++) c += ink[y * W + x]; rowInk[y] = c; }
  const nz = Array.from(rowInk).filter(v => v > 0);
  const med = median(nz);
  // 기본은 폭의 3.5%, 글씨가 성긴 페이지는 보통 줄의 절반 이하로 낮춰 놓친 줄이 없게 한다.
  const thr = Math.max(3, Math.min(Math.round(rw * (opts.rowFrac ?? 0.035)), Math.round(med * 0.5)));
  const lines = [];
  let y = 0;
  while (y < H) {
    if (rowInk[y] < thr) { y++; continue; }
    let y0 = y, y1 = y, gap = 0;
    while (y < H && (rowInk[y] >= thr || gap <= 1)) { if (rowInk[y] >= thr) { y1 = y; gap = 0; } else gap++; y++; }
    if (y1 - y0 + 1 >= 3) {
      let x0 = xb, x1 = xa;
      for (let yy = y0; yy <= y1; yy++) for (let x = xa; x < xb; x++) if (ink[yy * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
      if (x1 >= x0) {
        const bar = colX => { let c = 0; for (let yy = y0; yy <= y1; yy++) c += ink[yy * W + colX]; return c >= (y1 - y0 + 1) * 0.5; };
        // 줄 왼쪽 끝의 폭 3 이하 세로 막대(사진 둘레 틀 선의 찌꺼기)는 글씨가 아니므로 건너뛴다.
        for (let k = 0; k < 3; k++) {
          let e = x0;
          while (e + 1 <= x1 && (colAny(ink, W, y0, y1, e + 1) || colAny(ink, W, y0, y1, e + 2))) e++;
          if (e - x0 + 1 <= 3 && bar(x0) && e < x1) { let n = e + 1; while (n <= x1 && !colAny(ink, W, y0, y1, n)) n++; if (n > x1) break; x0 = n; } else break;
        }
        lines.push({ y0, y1, x0, x1 });
      }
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
  // 7칸 이동 평균으로 매끈하게 만들어, 기울어짐·그림 끝자락·글줄 끝 들쭉날쭉함이 열 사이 빈틈을 끊지 않게 한다.
  const sm = new Float32Array(W);
  for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let k = -3; k <= 3; k++) { const xx = x + k; if (xx >= 0 && xx < W) { s += col[xx]; n++; } } sm[x] = s / n; }
  const filled = Array.from(sm).filter(v => v > 0).sort((p, q) => p - q);
  const med = filled.length ? filled[filled.length >> 1] : 0;
  const lo = Math.round(W * 0.3), hi = Math.round(W * 0.7), quiet = Math.max(1, Math.round(H * 0.004), med * 0.38);
  const minW = Math.max(3, Math.round(W * 0.025));
  let best = null, s = -1;
  for (let x = lo; x <= hi + 1; x++) {
    const q = x <= hi && sm[x] <= quiet;
    if (q && s < 0) s = x;
    if (!q && s >= 0) { if (x - s >= minW && (!best || x - s > best[1] - best[0])) best = [s, x]; s = -1; }
  }
  if (!best) return null;
  // 들쭉날쭉한 글줄 끝이 열 사이 빈틈으로 오인되지 않도록, 빈틈 안쪽에 먹이 있는 줄이 전체 글줄의 20%를 넘으면 열 구분이 아니다.
  const gw = best[1] - best[0], g0 = best[0] + Math.floor(gw * 0.25), g1 = best[1] - 1 - Math.floor(gw * 0.25);
  let rowsInk = 0, rowsGap = 0;
  for (let y = 0; y < H; y++) { let any = false, inGap = false; for (let x = 0; x < W; x++) if (ink[y * W + x]) { any = true; if (x >= g0 && x <= g1) { inGap = true; break; } } if (any) rowsInk++; if (inGap) rowsGap++; }
  if (rowsInk && rowsGap > rowsInk * 0.2) return null;
  let left = 0, right = 0;
  for (let x = 0; x < best[0]; x++) left += col[x];
  for (let x = best[1]; x < W; x++) right += col[x];
  return left > total * 0.2 && right > total * 0.2 ? best : null;
}

function groupLines(lines, gapMax, frameYs = []) {
  const blocks = [];
  let cur = null;
  for (const ln of lines) {
    // 두 줄 사이에 긴 가로선(상자 테두리)이 지나가면 간격이 좁아도 다른 덩어리로 끊는다.
    const cut = cur && frameYs.some(y => y > cur.y1 && y < ln.y0);
    if (cur && !cut && ln.y0 - cur.y1 <= gapMax) { cur.y1 = Math.max(cur.y1, ln.y1); cur.x0 = Math.min(cur.x0, ln.x0); cur.x1 = Math.max(cur.x1, ln.x1); cur.lines.push(ln); }
    else { cur = { y0: ln.y0, y1: ln.y1, x0: ln.x0, x1: ln.x1, lines: [ln] }; blocks.push(cur); }
  }
  return blocks;
}

// 줄 맨 앞 글자 덩어리(띄어쓰기 전까지)의 가로 폭과, 그 덩어리 끝에 마침표 같은 작은 점이 있는지. 문제 번호("5.", "12.")는 짧고 점이 붙어 있다.
function leadAt(ink, W, ln, lh, gapMin) {
  let end = ln.x0, gap = 0;
  for (let x = ln.x0; x <= ln.x1; x++) {
    if (colAny(ink, W, ln.y0, ln.y1, x)) { end = x; gap = 0; } else { gap++; if (gap >= gapMin) break; }
  }
  // 덩어리 안의 글자 조각(연속한 먹 열)을 나누고 맨 오른쪽 조각이 줄 아래쪽에 붙은 작은 점인지 본다(동그라미 숫자 ①의 테두리 조각은 점이 아니다).
  const groups = [];
  let s = -1;
  for (let x = ln.x0; x <= end + 1; x++) {
    const has = x <= end && colAny(ink, W, ln.y0, ln.y1, x);
    if (has && s < 0) s = x;
    if (!has && s >= 0) { groups.push([s, x - 1]); s = -1; }
  }
  let dot = false;
  if (groups.length >= 2) {
    const [ga, gb] = groups[groups.length - 1];
    let top = ln.y1 + 1, bot = ln.y0 - 1;
    for (let y = ln.y0; y <= ln.y1; y++) for (let x = ga; x <= gb; x++) if (ink[y * W + x]) { if (y < top) top = y; if (y > bot) bot = y; }
    const h = ln.y1 - ln.y0 + 1;
    dot = (gb - ga + 1) <= Math.max(4, lh * 0.4) && (bot - top + 1) <= Math.max(5, lh * 0.5) && bot >= ln.y0 + lh * 0.7 && bot <= ln.y0 + lh * 1.35 && top >= ln.y0 + lh * 0.4;
  }
  // 점이 숫자에 붙어 한 덩어리로 보이는 경우: 덩어리 맨 오른쪽 두세 열의 먹이 줄 아래쪽에만 있고, 그 앞쪽에는 줄 위쪽까지 오르는 글자가 있으면 점으로 본다.
  if (!dot && end - ln.x0 + 1 >= lh * 1.15) {
    const tailTop = (x0, x1) => { let top = ln.y1 + 1; for (let x = x0; x <= x1; x++) for (let y = ln.y0; y <= Math.min(ln.y1, ln.y0 + Math.round(lh * 1.4)); y++) if (ink[y * W + x]) { if (y < top) top = y; break; } return top; };
    const tw = Math.max(2, Math.round(lh * 0.25));
    const tTop = tailTop(Math.max(ln.x0, end - tw + 1), end);
    const bTop = tailTop(ln.x0, Math.max(ln.x0, end - tw - 1));
    dot = tTop <= ln.y0 + lh * 1.4 && tTop >= ln.y0 + lh * 0.5 && bTop <= ln.y0 + lh * 0.3 && end - ln.x0 + 1 <= lh * 2.2;
  }
  return { width: end - ln.x0 + 1, dot };
}

function leadInfo(ink, W, ln, lh) {
  const g0 = Math.max(3, Math.round(lh * 0.36));
  const first = leadAt(ink, W, ln, lh, g0);
  const ok = r => r.dot && r.width >= lh * 0.6 && r.width <= lh * 2.6;
  if (ok(first)) return first;
  // 사진이 흐려 번호와 첫 낱말이 붙어 보이면 더 좁은 틈으로 다시 나눠 본다.
  for (const g of [2, 1]) { if (g >= g0) continue; const r = leadAt(ink, W, ln, lh, g); if (ok(r)) return r; }
  return first;
}

// 마지막 덩어리 맨 아래에 멀리 떨어진 한두 줄(쪽 번호, 바깥 테두리)이 있으면 덩어리에서 뺀다.
function trimFooter(blocks, H, gapMax, lh) {
  const b = blocks[blocks.length - 1];
  if (!b || b.lines.length < 3) return;
  const n = b.lines.length, thr = Math.max(gapMax * 2.5, lh * 2.5);
  for (let i = n - 1; i >= Math.max(1, n - 3); i--) {
    if (b.lines[i].y0 > H * 0.88 && b.lines[i].y0 - b.lines[i - 1].y1 > thr) {
      b.lines.length = i; b.y1 = b.lines[i - 1].y1;
      b.x0 = Math.min(...b.lines.map(l => l.x0)); b.x1 = Math.max(...b.lines.map(l => l.x1));
      return;
    }
  }
}

// 한 가로 범위(한 단) 안의 문제 덩어리를 찾는다.
function segmentRegion(ink, W, H, xa, xb, opts) {
  const lines = findLines(ink, W, H, xa, xb, opts);
  if (!lines.length) return [];
  const lh = median(lines.map(l => l.y1 - l.y0 + 1));
  const gaps = lines.slice(1).map((l, i) => l.y0 - lines[i].y1 - 1).filter(g => g >= 0);
  // 줄 사이 기본 간격의 2.2배를 넘으면 다른 덩어리로 본다(간격이 넉넉한 시험지도, 빽빽한 시험지도 맞는다).
  const q25 = gaps.length ? gaps.slice().sort((p, q) => p - q)[Math.floor((gaps.length - 1) * 0.25)] : 0;
  const gapMax = Math.max(lh * 0.9, q25 * 2.2, 6);
  const hLines = opts.hLines || [], thinRows = opts.thinRows || [];
  const frameYs = [...hLines.map(l => l.y), ...thinRows.map(l => l.y)];
  const gblocks = groupLines(lines, gapMax, frameYs);
  const cover = (y0, y1, bx0, bx1) => {
    const w = Math.max(1, bx1 - bx0);
    let m = hLines.reduce((a, l) => (l.y >= y0 && l.y <= y1 ? Math.max(a, (Math.min(l.x1, bx1) - Math.max(l.x0, bx0)) / w) : a), 0);
    for (const l of thinRows) if (l.y >= y0 && l.y <= y1 && Math.min(l.x1, bx1) - Math.max(l.x0, bx0) > w * 0.5) m = Math.max(m, Math.min(1, l.count / w));
    return m;
  };
  // 덩어리 위·아래에 긴 가로선이 모두 있으면 상자(보기 등) 안의 덩어리다.
  const boxedBlock = gblocks.map(b => { const t = cover(b.y0 - lh * 3.2, b.y0 + lh * 0.6, b.x0, b.x1), u = cover(b.y1 - lh * 0.6, b.y1 + lh * 3.2, b.x0, b.x1); return t >= 0.35 && u >= 0.35 && t + u >= 0.85; });
  const info = new Map();
  const lineBlock = new Map();
  gblocks.forEach((b, bi) => b.lines.forEach(l => lineBlock.set(l, bi)));
  const leadOf = l => { if (!info.has(l)) info.set(l, leadInfo(ink, W, l, lh)); return info.get(l); };
  const numLike = li => li.width >= lh * 0.6 && li.width <= lh * 2.6;
  // 후보: ① 번호 모양+점이 있는 줄(어디서든), ② 덩어리 첫 줄이 번호 모양인 줄. 상자 안의 줄은 제외.
  const gapAbove = new Map(lines.map((l, i) => [l, i ? l.y0 - lines[i - 1].y1 - 1 : Infinity]));
  // 문제 첫 줄은 대개 단 폭 끝까지 이어지는 긴 줄이고, ①②③ 선택지 줄이나 <보기> 제목은 짧다. 약한(점 없는) 후보는 긴 줄만 인정한다.
  const xe = lines.map(l => l.x1).sort((p, q) => p - q), xs0 = lines.map(l => l.x0).sort((p, q) => p - q);
  const colSpan = Math.max(1, xe[Math.floor((xe.length - 1) * 0.9)] - xs0[Math.floor((xs0.length - 1) * 0.1)]);
  const longLine = l => l.x1 - l.x0 >= colSpan * 0.65;
  const strong = new Set(), weak = new Set();
  for (const l of lines) { if (boxedBlock[lineBlock.get(l)] || l.y1 - l.y0 + 1 < lh * 0.6) continue; const li = leadOf(l); if (numLike(li) && li.dot && gapAbove.get(l) >= Math.max(4, q25 * 1.35)) strong.add(l); }
  gblocks.forEach((b, bi) => { if (boxedBlock[bi]) return; const n = bi === 0 ? Math.min(3, b.lines.length) : 1; for (let k = 0; k < n; k++) { const l = b.lines[k]; if (bi > 0 && gapAbove.get(l) < Math.max(lh * 1.1, gapMax * 1.0)) continue; if (numLike(leadOf(l)) && (longLine(l) || bi === 0)) { weak.add(l); if (bi === 0) break; } } });
  // 번호+마침표 모양의 줄이 둘 이상 있으면 그것만 문제 시작으로 믿는다(①, ㄱ 같은 선택지·보기 기호가 시작으로 오인되는 것을 막는다).
  
  const cands = [...new Set([...strong, ...weak])];
  const finishRaw = () => {
    // 번호를 못 찾으면 덩어리를 그대로 쓰되, 상자 안의 덩어리는 앞 덩어리에 붙인다.
    const out = [];
    gblocks.forEach((b, bi) => {
      if (boxedBlock[bi] && out.length) { const p = out[out.length - 1]; p.y1 = Math.max(p.y1, b.y1); p.x0 = Math.min(p.x0, b.x0); p.x1 = Math.max(p.x1, b.x1); p.lines.push(...b.lines); }
      else out.push({ ...b, lines: b.lines.slice() });
    });
    return out;
  };
  if (cands.length < 2) { const raw = finishRaw(); trimFooter(raw, H, gapMax, lh); return raw.map(b => ({ b, lh })); }
  // 번호 줄들은 같은 왼쪽 정렬선 위에 있다. 사진 원근 때문에 이 선도 조금 기울 수 있으므로 기울기를 바꿔 가며 가장 많은 후보가 걸치는 선을 찾는다.
  const tolA = Math.max(4, Math.round(W * 0.016));
  let bestFit = null;
  for (let sl = -0.04; sl <= 0.04001; sl += 0.004) {
    const rs = cands.map(l => ({ l, r: l.x0 - sl * l.y0, wgt: strong.has(l) ? 2 : 1 })).sort((p, q) => p.r - q.r);
    for (let i = 0; i < rs.length; i++) {
      let wsum = 0, cnt = 0, rsum = 0;
      for (let k = i; k < rs.length && rs[k].r - rs[i].r <= tolA * 1.5; k++) { wsum += rs[k].wgt; cnt++; rsum += rs[k].r; }
      const fit = { sl, base: rsum / cnt, wsum, cnt, left: rs[i].r };
      if (!bestFit || wsum > bestFit.wsum + 1e-9 || (Math.abs(wsum - bestFit.wsum) < 1e-9 && fit.left < bestFit.left)) bestFit = fit;
    }
  }
  const onLine = l => Math.abs(l.x0 - bestFit.sl * l.y0 - bestFit.base) <= tolA;
  let startLines = lines.filter(l => (strong.has(l) || weak.has(l)) && onLine(l));
  // 번호+마침표가 확실한 줄이 같은 정렬선에 둘 이상 있으면 그것을 믿고, 점이 없는 후보(그림 글자줄, 선택지 표의 첫 줄)는 첫 확실한 줄보다 위에 있을 때만 쓴다.
  const sure = startLines.filter(l => strong.has(l));
  if (sure.length >= 2) startLines = startLines.filter(l => strong.has(l) || (lineBlock.get(l) === 0 && l.y0 < sure[0].y0));
  if (startLines.length < 2) { const raw = finishRaw(); trimFooter(raw, H, gapMax, lh); return raw.map(b => ({ b, lh })); }
  const startSet = new Set(startLines);
  const out = [];
  let cur = null;
  const firstStart = lines.indexOf(startLines[0]);
  const headerLines = new Set();
  if (gblocks.length > 1 && gblocks[0].lines.length <= 2 && (gblocks[0].x1 - gblocks[0].x0 < (xb - xa) * 0.6 || gblocks[0].y1 < H * 0.06) && lines.indexOf(gblocks[1].lines[0]) <= firstStart) gblocks[0].lines.forEach(l => headerLines.add(l));
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (i < firstStart && (firstStart <= 2 || headerLines.has(l))) continue;   // 첫 문제 앞의 한두 줄은 머리글(과목명·쪽 번호)로 보고 버린다
    if (startSet.has(l) || !cur) { cur = { y0: l.y0, y1: l.y1, x0: l.x0, x1: l.x1, lines: [l] }; out.push(cur); }
    else { cur.y1 = Math.max(cur.y1, l.y1); cur.x0 = Math.min(cur.x0, l.x0); cur.x1 = Math.max(cur.x1, l.x1); cur.lines.push(l); }
  }
  // 한 줄짜리 조각이 위 덩어리와 가까이 붙어 있으면(선택지 둘째 줄 등) 새 문제가 아니라 앞 문제의 일부로 본다.
  const merged = [];
  for (const b of out) {
    const p = merged[merged.length - 1];
    if (p && b.lines.length === 1 && b.y0 - p.y1 - 1 < gapMax * 1.3) { p.y1 = Math.max(p.y1, b.y1); p.x0 = Math.min(p.x0, b.x0); p.x1 = Math.max(p.x1, b.x1); p.lines.push(...b.lines); }
    else merged.push(b);
  }
  trimFooter(merged, H, gapMax, lh);
  return merged.map(b => ({ b, lh }));
}

// 한 단(세로 띠)을 따로 떼어 그 단만의 기울기를 바로잡은 뒤 문제 덩어리를 찾는다(사진 원근 때문에 단마다 기울기가 조금씩 다르다).
function shearCols(src, Wr, H, t) {
  const out = new Uint8Array(Wr * H), cx = (Wr - 1) / 2;
  for (let x = 0; x < Wr; x++) {
    const d = Math.round((x - cx) * t);
    for (let y = 0; y < H; y++) { const ny = y + d; if (ny >= 0 && ny < H) out[ny * Wr + x] = src[y * Wr + x]; }
  }
  return out;
}

export function segmentBlocks(ink, W, H, opts = {}) {
  const cg = findColumnGap(ink, W, H);
  const regions = cg ? [[0, cg[0]], [cg[1], W]] : [[0, W]];
  const out = [];
  for (const [xa, xb] of regions) {
    const Wr = xb - xa;
    const crop = src => { if (!src) return null; const o = new Uint8Array(Wr * H); for (let y = 0; y < H; y++) for (let x = 0; x < Wr; x++) o[y * Wr + x] = src[y * W + xa + x]; return o; };
    let inkR = crop(ink), lightR = crop(opts.light), lightSR = crop(opts.lightS);
    const t = opts.regionSkew === false ? 0 : estimateSkew(inkR, Wr, H, 0.03, 0.003);
    if (t) { inkR = shearCols(inkR, Wr, H, t); if (lightR) lightR = shearCols(lightR, Wr, H, t); if (lightSR) lightSR = shearCols(lightSR, Wr, H, t); }
    const thinRows = [];
    if (lightSR) thinRows.push(...thinLineRows(lightSR, Wr, H));
    if (lightR) for (const l of thinLineRows(lightR, Wr, H)) if (!thinRows.some(m => Math.abs(m.y - l.y) <= 2)) thinRows.push(l);
    const hLines = [];
    if (lightR) removeLongRuns(lightR, Wr, H, 0.42, 0.28, hLines, 2);
    removeLongRuns(inkR, Wr, H, 0.42, 0.28);
    const cxr = (Wr - 1) / 2;
    for (const { b, lh } of segmentRegion(inkR, Wr, H, 0, Wr, { ...opts, hLines, thinRows })) {
      // 단 안에서 바로잡은 좌표를 원래 좌표로 되돌린다: 네모의 네 모서리를 되돌려 바깥 사각형을 만든다.
      const pts = [[b.x0, b.y0], [b.x1 + 1, b.y0], [b.x0, b.y1 + 1], [b.x1 + 1, b.y1 + 1]].map(([px, py]) => [px + xa, py - (px - cxr) * t]);
      const ys = pts.map(p => p[1]);
      const y0 = Math.max(0, Math.min(...ys)), y1 = Math.min(H, Math.max(...ys));
      out.push({ x: b.x0 + xa, y: y0, w: b.x1 - b.x0 + 1, h: y1 - y0, lines: b.lines.length, lh });
    }
  }
  return out;
}

// 회색조 사진 한 장에서 문제 덩어리를 찾아 0~1 비율 사각형 목록으로 돌려준다(읽는 순서: 위→아래, 두 단이면 왼쪽 단 먼저).
// 사진이 조금 기울어도 찾도록, 약간 기운 세로선(종이 테두리, 단 구분선)을 각도별로 세어 길게 이어진 것만 지운다.
export function removeTiltedVerticals(inks, W, H, minFrac = 0.4, maxTan = 0.05, step = 0.005) {
  const ref = inks[0];
  const found = [];
  for (let t = -maxTan; t <= maxTan + 1e-9; t += step) {
    const off = t > 0 ? Math.ceil(t * H) + 2 : 2;
    const cnt = new Uint16Array(W + Math.ceil(Math.abs(t) * H) + 6);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ref[y * W + x]) cnt[Math.round(x - y * t + off)]++;
    for (let k = 2; k < cnt.length - 2; k++) {
      const c = cnt[k] + cnt[k - 1] * 0.5 + cnt[k + 1] * 0.5;
      if (c >= H * minFrac && cnt[k] >= cnt[k - 1] && cnt[k] >= cnt[k + 1]) found.push({ t, k: k - off, c });
    }
  }
  // 같은 선이 여러 각도에서 잡히므로 가까운 것끼리는 가장 센 것 하나만 쓴다(세로 위치가 같은 y=H/2 기준으로 비교).
  found.sort((p, q) => q.c - p.c);
  const kept = [];
  for (const f of found) { const mid = f.k + (H / 2) * f.t; if (!kept.some(o => Math.abs(o.mid - mid) <= 4)) kept.push({ ...f, mid }); }
  for (const f of kept) {
    for (let y = 0; y < H; y++) {
      const cx = Math.round(f.k + y * f.t);
      for (let x = cx - 2; x <= cx + 2; x++) if (x >= 0 && x < W) for (const ink of inks) ink[y * W + x] = 0;
    }
  }
  return kept.length;
}

// 가로로만 5칸 평균을 내어 잡음을 줄인다(가로선은 그대로 남고 알갱이 잡음은 약해진다).
function smoothX(g, W, H, r = 2) {
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < W) { s += g[o + xx]; n++; } }
      out[o + x] = s / n;
    }
  }
  return out;
}

export function detectFromGray(gray0, W, H, opts = {}) {
  const prep = g => {
    const pb = paperBounds(g, W, H);
    const inset = Math.round(W * 0.035), insetY = Math.round(H * 0.02);
    const ink = inkFromGray(g, W, H);
    const light = inkFromGray(g, W, H, 0.93, 2, 215);
    const lightS = inkFromGray(smoothX(g, W, H), W, H, 0.93, 2, 215);   // 잡음에 강한 얇은 선 찾기 전용   // 연한 선(보기 상자 테두리 등)까지 잡는 느슨한 기준
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (x < pb.x0 + inset || x > pb.x1 - inset || y < pb.y0 + insetY || y > pb.y1 - insetY) { ink[y * W + x] = 0; light[y * W + x] = 0; lightS[y * W + x] = 0; }
    }
    return { ink, light, lightS };
  };
  let { ink, light, lightS } = prep(gray0);
  const t = opts.skew ?? estimateSkew(ink, W, H);
  const alpha = t ? Math.atan(t) : 0;
  if (alpha) {
    const g2 = rotateGray(gray0, W, H, alpha, 255);
    ({ ink, light, lightS } = prep(g2));
  }
  removeTiltedVerticals([ink, light, lightS], W, H);
  const blocks = segmentBlocks(ink, W, H, { rowFrac: 0.035, gap: 1.1, light, lightS, ...opts });
  const padX = W * 0.02, padY = H * 0.006;
  const cx = (W - 1) / 2, cy = (H - 1) / 2, c = Math.cos(alpha), s = Math.sin(alpha);
  const out = [];
  for (const b of blocks) {
    // 돌려 놓은 사진 좌표의 네 모서리를 원래 사진 좌표로 되돌려 바깥 사각형을 만든다.
    const pts = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([px, py]) => {
      const dx = px - cx, dy = py - cy;
      return [cx + dx * c + dy * s, cy - dx * s + dy * c];
    });
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x = Math.max(0, Math.min(...xs) - padX), y = Math.max(0, Math.min(...ys) - padY);
    const w = Math.min(W - x, Math.max(...xs) - Math.min(...xs) + padX * 2), h = Math.min(H - y, Math.max(...ys) - Math.min(...ys) + padY * 2);
    if (w < W * 0.08 || h < H * 0.025) continue;
    out.push({ x: Math.round(x / W * 1000) / 1000, y: Math.round(y / H * 1000) / 1000, w: Math.round(w / W * 1000) / 1000, h: Math.round(h / H * 1000) / 1000 });
  }
  return out.slice(0, 40);
}
