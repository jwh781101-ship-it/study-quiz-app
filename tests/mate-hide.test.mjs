import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const page = await readFile(new URL('../src/app/page.js', import.meta.url), 'utf8');
const css = await readFile(new URL('../src/app/student.css', import.meta.url), 'utf8');

test('메이트 숨기기 설정은 이 기기에 저장되고 시작할 때 읽는다', () => {
  assert.match(page, /\[hideMate,setHideMate\]=useState\(false\)/);
  assert.match(page, /setHideMate\(safeTextRead\('hideMate',''\)==='1'\)/);
  assert.match(page, /safeTextWrite\('hideMate',hide\?'1':'0'\)/);
});

test('숨기면 홈 카드, 하단 메뉴, 학습 보상 카드, 진행 화면 캐릭터가 나오지 않는다', () => {
  assert.match(page, /\{!hideMate[?&]<section className="mate-dashboard mate-compact"/);
  assert.match(page, /\.\.\.\(hideMate\?\[\]:\[\['mate','메이트'\]\]\)/);
  assert.match(page, /\{reward&&!hideMate&&<section className="reward-card"/);
  assert.match(page, /\{!hideMate&&<div style=\{\{width:150/);
  assert.match(page, /'home-dashboard'\+\(hideMate\?' no-mate':''\)/);
});

test('설정에 접근 가능한 메이트 보이기 스위치가 있고 경험치는 계속 쌓인다고 안내한다', () => {
  assert.match(page, /<label className="switch-row"><input type="checkbox" checked=\{!hideMate\} onChange=\{e=>changeHideMate\(!e.target.checked\)\}\/>/);
  assert.match(page, /경험치는 계속 쌓여요/);
});

test('홈 메이트 카드는 작은 카드이고 숨김 상태에서 학습 도구가 전체 폭을 쓴다', () => {
  assert.match(css, /\.home-dashboard\.no-mate\{[^}]*grid-template-areas:'hero' 'tools'/);
  assert.match(css, /\.mate-compact\{display:grid;grid-template-columns:72px/);
  assert.doesNotMatch(page, /mate-counters/);
});
