import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');

const layout = read('src/app/layout.js');
const css = read('src/app/student.css');
const manifest = JSON.parse(read('public/manifest.webmanifest'));

test('아이폰 홈 화면 앱: 화면 전체를 덮는 레이아웃으로 두고 상태바 자리는 우리가 채운다', () => {
  assert.match(layout, /viewportFit: 'cover'/);
  assert.match(layout, /themeColor: '#ffffff'/);
  assert.match(layout, /<div className="statusbar-fill" aria-hidden="true"/);
});

test('스플래시·상태바 색을 헤더와 같은 흰색으로 맞춘다(크림색이 위쪽에 비치지 않게)', () => {
  assert.equal(manifest.theme_color, '#ffffff');
  assert.equal(manifest.background_color, '#ffffff');
  assert.equal(manifest.display, 'standalone');
});

test('맨 위에 붙는 불투명 막대: 홈 화면 앱에서만, 상태바 높이만큼, 폭 전체로', () => {
  assert.match(css, /\.statusbar-fill\{display:none\}/, '브라우저에서는 흰 줄이 보이지 않아야 한다');
  assert.match(css, /@media\(display-mode:standalone\)\{/);
  assert.match(css, /\.statusbar-fill\{display:block;position:fixed;top:0;left:0;right:0;height:max\(8px,env\(safe-area-inset-top,0px\)\);background:#fff;z-index:60;pointer-events:none\}/);
});

test('헤더는 반투명이 아니라 불투명 흰색이다', () => {
  assert.doesNotMatch(css, /\.top\{background:rgba\(255,255,255/);
  assert.match(css, /\.top\{background:#fff;border-bottom:1px solid var\(--line\)\}/);
});

test('홈 화면 앱에서 헤더·화면 안쪽 고정 헤더가 상태바 아래에서 시작한다', () => {
  assert.match(css, /\.top\{background:#fff;padding-top:env\(safe-area-inset-top,0px\)\}/);
  assert.match(css, /\.study-aux-screen>div\[style\*="sticky"\],\.eng-root>div\[style\*="sticky"\]\{padding-top:calc\(16px \+ env\(safe-area-inset-top,0px\)\)!important\}/);
});
