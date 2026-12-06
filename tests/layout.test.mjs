import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const layout = await import('data:text/javascript;base64,' + Buffer.from(read('src/app/lib/layout.js')).toString('base64'));

const page = (W, H, bg = 255) => ({ W, H, g: new Float32Array(W * H).fill(bg) });
function box(p, x, y, w, h, v = 40) { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) p.g[yy * p.W + xx] = v; }
// 글씨 줄 흉내: 가운데가 비지 않도록 촘촘한 가로 막대
function textLine(p, x, y, w, h = 8) { for (let xx = x; xx < x + w; xx += 6) box(p, xx, y, 4, h); }
function problem(p, x, y, lines) {
  box(p, x, y, 12, 8); // 문제 번호
  textLine(p, x + 20, y, 140);
  for (let i = 1; i < lines; i++) textLine(p, x + 20, y + i * 12, 150);
  return y + lines * 12;
}

test('문제 사이 빈 줄을 기준으로 문제 덩어리를 나눈다', () => {
  const p = page(300, 400);
  let y = 30;
  y = problem(p, 24, y, 3) + 22;
  y = problem(p, 24, y, 2) + 22;
  problem(p, 24, y, 4);
  const blocks = layout.detectFromGray(p.g, p.W, p.H);
  assert.equal(blocks.length, 3);
  assert.ok(blocks[0].y < blocks[1].y && blocks[1].y < blocks[2].y);
  for (const b of blocks) { assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1.0001 && b.y + b.h <= 1.0001); }
});

test('번호로 시작하지 않는 조각(그림 아래쪽 등)은 앞 문제에 붙인다', () => {
  const p = page(300, 400);
  let y = problem(p, 24, 30, 2) + 22;           // 1번
  y = problem(p, 24, y, 2);                       // 2번 글
  textLine(p, 120, y + 14, 90, 20);               // 2번 그림(큰 간격 뒤에 오른쪽에 떨어진 조각)
  y = y + 14 + 20 + 22;
  problem(p, 24, y, 2);                           // 3번
  const blocks = layout.detectFromGray(p.g, p.W, p.H);
  assert.equal(blocks.length, 3);
});

test('조명이 한쪽으로 어두워져도 글씨만 찾는다', () => {
  const p = page(300, 400);
  for (let y = 0; y < p.H; y++) for (let x = 0; x < p.W; x++) p.g[y * p.W + x] = 255 - x * 0.18; // 왼→오른쪽으로 서서히 어두워짐
  let y = 30;
  y = problem(p, 24, y, 3) + 22;
  problem(p, 24, y, 3);
  assert.equal(layout.detectFromGray(p.g, p.W, p.H).length, 2);
});

test('사진 둘레의 테두리 선은 문제로 잡지 않는다', () => {
  const p = page(300, 400);
  box(p, 8, 8, 284, 2); box(p, 8, 390, 284, 2); box(p, 8, 8, 2, 384); box(p, 290, 8, 2, 384);
  let y = 30;
  y = problem(p, 24, y, 3) + 22;
  problem(p, 24, y, 3);
  const blocks = layout.detectFromGray(p.g, p.W, p.H);
  assert.equal(blocks.length, 2);
  assert.ok(blocks.every(b => b.h < 0.4));
});

test('두 단으로 나뉜 시험지는 단마다 문제를 찾고 왼쪽 단을 먼저 돌려준다', () => {
  const p = page(400, 400);
  let y = 30;
  y = problem(p, 20, y, 3) + 26; problem(p, 20, y, 3);
  y = 30;
  y = problem(p, 220, y, 3) + 26; problem(p, 220, y, 3);
  const gap = layout.findColumnGap(layout.inkFromGray(p.g, p.W, p.H), p.W, p.H);
  assert.ok(gap && gap[0] > 150 && gap[1] < 260);
  const blocks = layout.detectFromGray(p.g, p.W, p.H);
  assert.equal(blocks.length, 4);
  assert.ok(blocks[0].x < 0.5 && blocks[1].x < 0.5 && blocks[2].x >= 0.5 && blocks[3].x >= 0.5);
});

test('글씨가 없는 사진은 빈 목록을 돌려준다', () => {
  const p = page(200, 300);
  assert.deepEqual(layout.detectFromGray(p.g, p.W, p.H), []);
});

// 새 검출기(v2): 기울기 보정, 상자(보기) 묶기, 번호 모양 시작 줄, 머리글·꼬리말
function digitLine(p, x, y) { box(p, x, y, 5, 8); box(p, x + 7, y + 6, 2, 2); textLine(p, x + 20, y, 150); } // 번호 + 점 + 글
test('v2: 사진이 기울어져도 기울기를 바로잡아 문제를 나눈다', () => {
  const p = page(300, 420);
  let y = 30;
  for (let n = 0; n < 4; n++) { digitLine(p, 24, y); textLine(p, 44, y + 12, 150); textLine(p, 44, y + 24, 120); y += 24 + 8 + 24; }
  const rot = layout.rotateGray(p.g, p.W, p.H, 2.2 * Math.PI / 180, 255);
  const blocks = layout.detectFromGray(rot, p.W, p.H);
  assert.equal(blocks.length, 4);
  assert.ok(Math.abs(layout.estimateSkew(layout.inkFromGray(rot, p.W, p.H), p.W, p.H)) > 0.02);
});

test('v2: 위아래 가로선으로 둘러싸인 보기 상자는 앞 문제에 붙인다', () => {
  const p = page(300, 420);
  let y = 30;
  digitLine(p, 24, y); textLine(p, 44, y + 12, 150); y += 40;
  box(p, 40, y, 220, 1, 90);                  // 상자 윗선
  y += 8; textLine(p, 50, y, 150); textLine(p, 50, y + 12, 140); textLine(p, 50, y + 24, 150); y += 40;
  box(p, 40, y, 220, 1, 90);                  // 상자 아랫선
  y += 36;
  digitLine(p, 24, y); textLine(p, 44, y + 12, 150); textLine(p, 44, y + 24, 120);
  const blocks = layout.detectFromGray(p.g, p.W, p.H);
  assert.equal(blocks.length, 2);
});

test('v2: 한 줄 간격으로 붙은 선택지(①②)는 새 문제로 나누지 않는다', () => {
  const p = page(300, 420);
  let y = 30;
  for (let n = 0; n < 3; n++) {
    digitLine(p, 24, y); textLine(p, 44 + (y * 7) % 5, y + 12, 150); y += 24;
    for (let k = 0; k < 4; k++) { box(p, 44, y, 7, 8); textLine(p, 56 + (y * 7) % 5, y, 100); y += 12; }
    y += 24;
  }
  const blocks = layout.detectFromGray(p.g, p.W, p.H);
  assert.equal(blocks.length, 3);
});

test('v2: 단 사이 빈틈이 얇아도 두 단을 나누고, 맨 아래 쪽 번호는 문제에 넣지 않는다', () => {
  const p = page(400, 520);
  for (const x0 of [20, 220]) {
    let y = 30;
    for (let n = 0; n < 3; n++) { digitLine(p, x0, y); textLine(p, x0 + 20, y + 12, 130); textLine(p, x0 + 20, y + 24, 100); y += 24 + 8 + 30; }
  }
  textLine(p, 170, 495, 50, 8);               // 쪽 번호
  const blocks = layout.detectFromGray(p.g, p.W, p.H);
  assert.equal(blocks.length, 6);
  assert.ok(blocks.every(b => b.y + b.h < 0.95));
});

test('v2: 새 검출기는 필요한 도구를 내보낸다', () => {
  for (const name of ['thinLineRows', 'rotateGray', 'estimateSkew', 'paperBounds', 'removeLongRuns', 'findColumnGap', 'segmentBlocks', 'detectFromGray', 'inkFromGray']) assert.equal(typeof layout[name], 'function', name);
});

test('v3: 살짝 기운 긴 세로선(종이 테두리)은 지우고 글씨는 남긴다', () => {
  const W = 200, H = 400;
  const ink = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { const x = Math.round(30 + y * 0.02); ink[y * W + x] = 1; ink[y * W + x + 1] = 1; }   // 1.1도 기운 선
  for (let x = 80; x < 140; x++) for (let y = 100; y < 108; y++) ink[y * W + x] = 1;                                // 글씨 덩어리
  const kept = layout.removeTiltedVerticals([ink], W, H);
  assert.ok(kept >= 1);
  let line = 0, text = 0;
  for (let y = 0; y < H; y++) { const x = Math.round(30 + y * 0.02); line += ink[y * W + x]; }
  for (let x = 80; x < 140; x++) for (let y = 100; y < 108; y++) text += ink[y * W + x];
  assert.equal(line, 0);
  assert.equal(text, 60 * 8);
});

test('v3: 글줄 끝이 들쭉날쭉할 뿐인 한 단짜리 페이지를 두 단으로 오인하지 않는다', () => {
  const p = page(300, 400);
  for (let i = 0; i < 12; i++) { const y = 30 + i * 28; textLine(p, 30 + (y * 7) % 5, y, 150); textLine(p, 30 + (y * 3) % 5, y + 12, 70 + (i % 3) * 20); }
  assert.equal(layout.findColumnGap(layout.inkFromGray(p.g, p.W, p.H), p.W, p.H), null);
});
