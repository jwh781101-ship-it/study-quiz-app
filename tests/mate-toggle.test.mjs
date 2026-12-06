import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const page = read('src/app/page.js');
const css = read('src/app/student.css');

test('홈 메이트 카드 왼쪽 위에 메이트 보이기 스위치가 있고 꺼도 홈에서 다시 켤 수 있다', () => {
  assert.match(page, /<section className="mate-dashboard mate-compact"[^>]*><label className="mate-toggle"><input type="checkbox" checked=\{true\} onChange=\{\(\)=>changeHideMate\(true\)\}/);
  assert.match(page, /<section className="mate-off" aria-label="메이트 숨김"><label className="mate-toggle"><input type="checkbox" checked=\{false\} onChange=\{\(\)=>changeHideMate\(false\)\}/);
  assert.match(css, /\.mate-compact\{grid-template-areas:'tog tog' 'art body' 'btn btn'\}/);
  assert.match(css, /\.mate-toggle\{[^}]*grid-area:tog/);
});

test('로그인과 학습 기록이 지워지지 않도록 브라우저에 영구 저장을 요청한다', () => {
  assert.match(page, /navigator\.storage\?\.persist\?\.\(\)/);
});
