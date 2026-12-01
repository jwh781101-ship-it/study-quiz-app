import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const load = path => import('data:text/javascript;base64,' + Buffer.from(read(path)).toString('base64'));
const zoom = await load('src/app/lib/zoom.js');
const hints = await load('src/app/lib/hints.js');
const solver = read('src/app/ProblemSolver.js');
const client = read('src/app/lib/zoom-client.js');

test('2x2 구역은 사진 전체를 덮고 안쪽 경계만 겹친다', () => {
  const rects = zoom.tileRects(4000, 3000, 2, 2, 0.12);
  assert.equal(rects.length, 4);
  assert.deepEqual(rects[0], { x: 0, y: 0, w: 2120, h: 1590 });
  assert.deepEqual(rects[3], { x: 1880, y: 1410, w: 2120, h: 1590 });
  for (const r of rects) { assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 4000 && r.y + r.h <= 3000); }
  // 가운데 줄: 왼쪽 구역 끝(2120)이 오른쪽 구역 시작(1880)보다 커서 겹친다.
  assert.ok(rects[0].x + rects[0].w > rects[1].x);
  assert.ok(rects[0].y + rects[0].h > rects[2].y);
  assert.equal(rects[1].x + rects[1].w, 4000);
  assert.equal(rects[2].y + rects[2].h, 3000);
});

test('위·아래 2구역(1열)은 가로를 그대로 쓴다', () => {
  const rects = zoom.tileRects(3000, 4000, 1, 2, 0.1);
  assert.deepEqual(rects, [{ x: 0, y: 0, w: 3000, h: 2100 }, { x: 0, y: 1900, w: 3000, h: 2100 }]);
});

test('해상도가 낮은 원본은 확대해도 소용없으니 건너뛴다', () => {
  assert.equal(zoom.zoomWorthIt(4000, 3000), true);
  assert.equal(zoom.zoomWorthIt(2080, 1000), true);
  assert.equal(zoom.zoomWorthIt(1792, 1344), false);
  assert.equal(zoom.zoomWorthIt(1200, 900), false);
  assert.equal(zoom.zoomWorthIt(NaN, 900), false);
});

test('사진 한 장은 4구역, 두 장은 각각 위·아래로 나눈다', () => {
  assert.deepEqual(zoom.gridFor(1), { cols: 2, rows: 2, label: '위·아래, 좌·우 4' });
  assert.deepEqual(zoom.gridFor(2), { cols: 1, rows: 2, label: '위·아래 2' });
  assert.equal(zoom.MAX_ZOOM_SOURCES, 2);
});

test('답변 끝의 확인불가 표시에서 번호를 뽑고 화면용 글에서는 뺀다', () => {
  const answer = '**1.** x = 4\n**2.** x = 5\n\n[확인불가: 3, 7번]';
  const out = hints.parseUnreadable(answer);
  assert.deepEqual(out.numbers, ['3', '7']);
  assert.equal(out.text, '**1.** x = 4\n**2.** x = 5');
  assert.deepEqual(hints.parseUnreadable('풀이 끝 [확인불가：(2)]').numbers, ['(2)']);
  assert.deepEqual(hints.parseUnreadable('[확인불가: 없음]').numbers, []);
  assert.deepEqual(hints.parseUnreadable('모두 풀었어요').numbers, []);
  assert.equal(hints.parseUnreadable('모두 풀었어요').text, '모두 풀었어요');
  assert.deepEqual(hints.parseUnreadable('[확인불가: 3, 3, 4]').numbers, ['3', '4']);
  assert.equal(hints.parseUnreadable('[확인불가: 1,2,3,4,5,6,7,8,9,10]').numbers.length, 8);
  assert.deepEqual(hints.parseUnreadable(undefined), { numbers: [], text: '' });
  // 못 읽은 문제와 읽었지만 의심스러운 문제 표시를 함께 모은다.
  const both = hints.parseUnreadable('풀이\n[확인불가: 3]\n[불확실: 6, 8]');
  assert.deepEqual(both.numbers, ['3', '6', '8']);
  assert.equal(both.text, '풀이');
  assert.deepEqual(hints.parseUnreadable('[확인불가: 문제가 아주아주 길게 적혀 있는 문장입니다]').numbers, []);
});

test('풀이 요청 문장은 판독 불가 표시 지시를 붙이고 서버 한도 5,000자를 지킨다', () => {
  const plain = hints.solveSupplement('3번만', { brief: false });
  assert.ok(plain.startsWith('3번만\n\n'));
  assert.ok(plain.endsWith(hints.UNREADABLE_INSTRUCTION));
  assert.match(hints.UNREADABLE_INSTRUCTION, /\[확인불가: 3, 7\]/);
  assert.match(hints.UNREADABLE_INSTRUCTION, /\[불확실: 6, 8\]/);
  assert.ok(!plain.includes(hints.BRIEF_INSTRUCTION));
  const brief = hints.solveSupplement('', { brief: true });
  assert.ok(brief.includes(hints.BRIEF_INSTRUCTION) && brief.endsWith(hints.UNREADABLE_INSTRUCTION));
  assert.ok(hints.solveSupplement('가'.repeat(9000), { brief: true }).length <= 5000);
});

test('확대 재시도 문장은 번호와 구역 설명을 담고 판독 불가 표시는 다시 요구하지 않는다', () => {
  const text = hints.zoomSupplement('33번 이후만', ['3', '7'], { grid: '위·아래, 좌·우 4', brief: true });
  assert.ok(text.startsWith('33번 이후만\n\n'));
  assert.match(text, /같은 시험지를 위·아래, 좌·우 4 구역으로 나누어 확대한 것/);
  assert.match(text, /3, 7번/);
  assert.match(text, /읽을 수 없음/);
  assert.ok(!text.includes('[확인불가'));
  assert.ok(text.includes(hints.BRIEF_INSTRUCTION));
  assert.ok(hints.zoomSupplement('가'.repeat(9000), ['1']).length <= 5000);
});

test('풀이 화면은 판독 불가 번호가 있을 때만 자동으로 확대해 다시 풀고 결과를 따로 보여 준다', () => {
  assert.match(solver, /if\(photo&&!hintOnly\)runZoom\(data\.response,images,'',brief\)/);
  assert.match(solver, /const numbers=parseUnreadable\(response\)\.numbers;\s*if\(!numbers\.length\)return;/);
  assert.match(solver, /sources\.length>MAX_ZOOM_SOURCES/);
  assert.match(solver, /zoomSupplement\(userText,numbers,\{grid:grid\.label,brief:briefOn\}\)/);
  assert.match(solver, /\{zoom&&<ZoomCard zoom=\{zoom\}\/>\}/);
  assert.match(solver, /response:parseUnreadable\(result\.response\)\.text/);
  assert.match(solver, /meta:\{zoom:true,hintOnly:false,grade\}/);
});

test('원본 해상도가 낮으면 확대하지 못했다고 안내하고, 확대본은 원본 파일의 구역을 잘라 만든다', () => {
  assert.match(solver, /reason==='small'\?'올린 사진 자체의 해상도가 낮아/);
  assert.match(client, /ctx\.drawImage\(img, rect\.x, rect\.y, rect\.w, rect\.h, 0, 0, canvas\.width, canvas\.height\)/);
  assert.match(client, /if \(!zoomWorthIt\(width, height, edge\)\) return \{ tiles: \[\], reason: 'small'/);
  assert.match(client, /URL\.revokeObjectURL\(url\)/);
});
