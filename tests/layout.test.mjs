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
