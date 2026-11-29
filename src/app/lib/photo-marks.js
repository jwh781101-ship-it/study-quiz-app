// 사진 채점 결과 위에 그릴 붉은 색연필 표시를 계산하는 순수 함수 모음.
// 좌표 입력은 사진 표시 방향 기준 0~1 정규화 사각형이고, 출력은 사진 픽셀 좌표의 path 문자열이다.

export const MARK_COLOR = '#cf1f2a';

const MAX_WIDTH_TOLERANCE = 1e-6;

export function validBox(box, maxWidth = 0.6, maxHeight = 0.35) {
  if (!box || typeof box !== 'object' || Array.isArray(box)) return false;
  const { x, y, width, height } = box;
  if (![x, y, width, height].every(v => typeof v === 'number' && Number.isFinite(v))) return false;
  return x >= 0 && y >= 0 && width > 0 && height > 0
    && x + width <= 1 + MAX_WIDTH_TOLERANCE && y + height <= 1 + MAX_WIDTH_TOLERANCE
    && width <= maxWidth && height <= maxHeight;
}

export function answerText(item) {
  const value = item && item.correctAnswer;
  return typeof value === 'string' ? value.trim() : (typeof value === 'number' ? String(value) : '');
}

// 번호에 그릴 표시: 정답은 큰 동그라미, 오답과 미작성은 굵은 사선. 불명확은 표시하지 않는다.
export function numberMarkKind(item) {
  if (!item || !validBox(item.questionNumberBox, 0.2, 0.12)) return null;
  if (item.status === 'correct' && item.confident === true) return 'circle';
  if (item.status === 'incorrect' && item.confident === true) return 'slash';
  if (item.status === 'unanswered') return 'slash';
  return null;
}

export function choiceBoxOf(item) {
  return item && validBox(item.correctChoiceBox, 0.25, 0.16) ? item.correctChoiceBox : null;
}

// 정답 번호 위치가 확실할 때만 정답 체크를 그린다. 정답 텍스트가 있어야 한다.
export function hasChoiceMark(item, selected = false) {
  if (!item || !choiceBoxOf(item) || !answerText(item)) return false;
  if (selected) return true;
  return ['incorrect', 'unanswered', 'unclear'].includes(item.status);
}

export function gradeCounts(results) {
  const counts = { total: 0, correct: 0, incorrect: 0, unanswered: 0, unclear: 0 };
  for (const item of Array.isArray(results) ? results : []) {
    counts.total += 1;
    if (item && Object.hasOwn(counts, item.status) && item.status !== 'total') counts[item.status] += 1;
  }
  return counts;
}

function hash(seed) {
  const v = Math.sin(seed * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}
function rand(seed) { return hash(seed) * 2 - 1; }
function fmt(n) { return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '0'; }
function clamp(n, min, max) { return Math.min(Math.max(n, min), max); }

function smoothPath(points) {
  if (!points.length) return '';
  let d = `M ${fmt(points[0][0])} ${fmt(points[0][1])}`;
  for (let i = 1; i < points.length; i += 1) {
    const p0 = points[i - 2] || points[i - 1];
    const p1 = points[i - 1];
    const p2 = points[i];
    const p3 = points[i + 1] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(p2[0])} ${fmt(p2[1])}`;
  }
  return d;
}

// 한 바퀴를 조금 넘겨 시작점이 겹치는 손그림 동그라미.
export function handEllipse(cx, cy, rx, ry, seed = 1) {
  const points = [];
  const n = 34;
  const start = Math.PI * 0.72 + rand(seed) * 0.22;
  const sweep = Math.PI * 2 * (1.06 + hash(seed + 5) * 0.05);
  for (let i = 0; i <= n; i += 1) {
    const t = start + sweep * (i / n);
    const wobble = 1 + rand(seed + i * 3.7) * 0.02 + Math.sin(t * 3 + seed) * 0.012;
    points.push([cx + Math.cos(t) * rx * wobble, cy + Math.sin(t) * ry * wobble]);
  }
  return smoothPath(points);
}

// 번호를 가로지르는 굵은 사선. 살짝 휘고 끝이 조금 삐져나온다.
export function slashPath(cx, cy, dx, dy, seed = 1, variant = 0) {
  const length = Math.hypot(dx, dy) || 1;
  const px = -dy / length, py = dx / length;
  const bow = rand(seed + variant * 17) * 0.16;
  const offset = variant ? (hash(seed + 3) - 0.5) * 2.4 : 0;
  const x1 = cx - dx + px * offset, y1 = cy + dy + py * offset;
  const x2 = cx + dx + px * offset, y2 = cy - dy + py * offset;
  const mx = cx + px * bow * length + px * offset, my = cy + py * bow * length + py * offset;
  return `M ${fmt(x1)} ${fmt(y1)} Q ${fmt(mx)} ${fmt(my)} ${fmt(x2)} ${fmt(y2)}`;
}

function checkPath(box, strong, seed) {
  const { x, y, w, h } = box;
  const j = strong ? 0.02 : 0.035;
  const jitter = (s) => rand(seed * 9 + s) * j;
  const p1 = [x + w * (0.12 + jitter(1)), y + h * (0.54 + jitter(2))];
  const p2 = [x + w * (0.38 + jitter(3)), y + h * (0.84 + jitter(4))];
  const p3 = [x + w * (0.94 + jitter(5)), y + h * (0.1 + jitter(6))];
  return `M ${fmt(p1[0])} ${fmt(p1[1])} L ${fmt(p2[0])} ${fmt(p2[1])} L ${fmt(p3[0])} ${fmt(p3[1])}`;
}

function badgeLabel(answer) {
  const clean = String(answer).replace(/\s+/g, ' ').trim();
  const short = clean.length > 12 ? clean.slice(0, 11) + '…' : clean;
  return short ? '정답 ' + short : '';
}

function badgeGeometry(anchor, label, W, H, unit) {
  const fontSize = clamp(unit * 0.021, 12, unit * 0.034);
  const padX = fontSize * 0.5;
  const width = Math.min(label.length * fontSize * 0.98 + padX * 2, W * 0.42);
  const height = fontSize * 1.7;
  let x = anchor.x + anchor.w + unit * 0.012;
  let y = anchor.y + anchor.h * 0.1 - height - unit * 0.004;
  y = clamp(y, 2, Math.max(2, H - height - 2));
  if (x + width > W - 2) x = Math.max(2, anchor.x - width - unit * 0.012);
  if (x + width > W - 2) x = Math.max(2, W - width - 2);
  return { x, y, w: width, h: height, fontSize, label };
}

export function buildMarks(result, size, selectedIndex = null) {
  const items = result && Array.isArray(result.results) ? result.results : [];
  if (!size || !(size.width > 0) || !(size.height > 0) || !items.length) return [];
  const W = size.width, H = size.height, unit = Math.min(W, H);
  const pixels = b => ({ x: b.x * W, y: b.y * H, w: b.width * W, h: b.height * H });
  const numberBoxOf = item => (validBox(item && item.questionNumberBox, 0.2, 0.12) ? pixels(item.questionNumberBox) : null);
  const centers = items.map((item, i) => {
    const b = numberBoxOf(item);
    return b ? { i, x: b.x + b.w / 2, y: b.y + b.h / 2 } : null;
  }).filter(Boolean);
  const marks = [];

  items.forEach((item, i) => {
    if (!item || typeof item !== 'object') return;
    const kind = numberMarkKind(item);
    if (kind) {
      const b = numberBoxOf(item);
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const allow = Math.max(1, Math.min(cx, cy, W - cx, H - cy) - 1);
      let rx = Math.max(b.w * 0.95, unit * 0.018);
      let ry = Math.max(b.h * 1.0, unit * 0.018);
      // 이웃 번호까지 번지지 않도록 간격의 일부로 제한한다.
      for (const other of centers) {
        if (other.i === i) continue;
        const distance = Math.hypot(other.x - cx, other.y - cy);
        if (distance > 0) { rx = Math.min(rx, distance * 0.44); ry = Math.min(ry, distance * 0.44); }
      }
      rx = Math.min(rx, allow, unit * 0.055);
      ry = Math.min(ry, allow, unit * 0.055);
      if (rx > 1 && ry > 1) {
        if (kind === 'circle') {
          const width = clamp(unit * 0.005, 2, unit * 0.012);
          marks.push({
            key: `${i}-number`, kind: 'number', mark: 'circle', itemIndex: i, color: MARK_COLOR,
            paths: [
              { d: handEllipse(cx, cy, rx, ry, i * 7 + 1), width, opacity: 0.82 },
              { d: handEllipse(cx, cy, rx * 0.99, ry * 0.99, i * 7 + 2), width: width * 2.4, opacity: 0.18 },
              { d: handEllipse(cx, cy, rx * 0.94, ry * 0.96, i * 7 + 3), width: width * 0.55, opacity: 0.6 },
            ],
          });
        } else {
          const dx = Math.min(Math.max(rx * 1.2, b.w * 0.75), allow * 0.92);
          const dy = Math.min(Math.max(ry * 1.2, b.h * 0.75), allow * 0.92);
          const width = clamp(unit * 0.0072, 3, unit * 0.02);
          marks.push({
            key: `${i}-number`, kind: 'number', mark: 'slash', itemIndex: i, color: MARK_COLOR,
            paths: [
              { d: slashPath(cx, cy, dx, dy, i * 5 + 11, 0), width, opacity: 0.88 },
              { d: slashPath(cx, cy, dx, dy, i * 5 + 11, 1), width: width * 0.62, opacity: 0.72 },
              { d: slashPath(cx, cy, dx, dy, i * 5 + 12, 0), width: width * 2.1, opacity: 0.18 },
            ],
          });
        }
      }
    }

    const selected = selectedIndex === i;
    const box = choiceBoxOf(item);
    if (box && hasChoiceMark(item, selected)) {
      const b = pixels(box);
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      let rx = Math.max(b.w * 0.92, b.h * 0.92, unit * 0.006);
      let ry = Math.max(b.h * 0.98, b.w * 0.55, unit * 0.006);
      rx = Math.min(rx, Math.max(1, Math.min(cx, W - cx) - 1));
      ry = Math.min(ry, Math.max(1, Math.min(cy, H - cy) - 1));
      const width = clamp(unit * (selected ? 0.0055 : 0.0036), 1.6, unit * 0.013);
      const paths = [{ d: checkPath(b, selected, i * 3 + 4), width, opacity: selected ? 0.95 : 0.8 }];
      if (selected) {
        paths.unshift({ d: handEllipse(cx, cy, rx * 1.08, ry * 1.08, i * 13 + 21), width: width * 0.8, opacity: 0.85 });
        paths.push({ d: checkPath(b, selected, i * 3 + 4), width: width * 2.3, opacity: 0.2 });
      }
      marks.push({ key: `${i}-choice`, kind: 'choice', mark: 'check', itemIndex: i, color: MARK_COLOR, paths });
    }

    if (selected) {
      const label = badgeLabel(answerText(item));
      const anchorBox = numberBoxOf(item) || (validBox(item.answerBox) ? pixels(item.answerBox) : null);
      if (label && anchorBox) {
        marks.push({
          key: `${i}-badge`, kind: 'badge', mark: 'badge', itemIndex: i, color: MARK_COLOR,
          paths: [], badge: badgeGeometry(anchorBox, label, W, H, unit),
        });
      }
    }
  });

  return marks;
}

// 사진 위에서 문항을 누를 수 있는 영역. 문제 영역을 먼저 두고 번호 영역을 위에 겹쳐 번호를 누르면 그 문항이 선택된다.
export function hitBoxes(result, size) {
  const items = result && Array.isArray(result.results) ? result.results : [];
  if (!size || !(size.width > 0) || !(size.height > 0)) return [];
  const W = size.width, H = size.height;
  const convert = source => {
    const x = clamp(source.x * W - W * 0.005, 0, W);
    const y = clamp(source.y * H - H * 0.005, 0, H);
    const w = clamp(source.width * W + W * 0.01, 0, W - x);
    const h = clamp(source.height * H + H * 0.01, 0, H - y);
    return w > 0 && h > 0 ? { x, y, w, h } : null;
  };
  const boxes = [];
  items.forEach((item, i) => {
    if (item && typeof item === 'object' && validBox(item.answerBox)) boxes.push({ itemIndex: i, ...convert(item.answerBox) });
  });
  items.forEach((item, i) => {
    if (item && typeof item === 'object' && validBox(item.questionNumberBox, 0.2, 0.12)) boxes.push({ itemIndex: i, ...convert(item.questionNumberBox) });
  });
  return boxes.filter(box => Number.isFinite(box.x) && Number.isFinite(box.y));
}

export function marksSummary(counts) {
  const parts = [];
  if (counts.correct) parts.push('정답 ' + counts.correct);
  if (counts.incorrect) parts.push('오답 ' + counts.incorrect);
  if (counts.unanswered) parts.push('미작성 ' + counts.unanswered);
  if (counts.unclear) parts.push('확인 필요 ' + counts.unclear);
  return parts.length ? parts.join(' · ') : '표시할 채점 결과가 없어요';
}
