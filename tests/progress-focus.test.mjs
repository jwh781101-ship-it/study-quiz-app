import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scrollToProgress, progressScrollBehavior, scheduleProgressScroll } from '../src/app/lib/progress-focus.js';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const page = read('src/app/page.js');
const solver = read('src/app/ProblemSolver.js');
const grader = read('src/app/PhotoGrader.js');
const english = read('src/app/english.js');
const hook = read('src/app/lib/use-progress-focus.js');

const plainWindow = () => ({ scrolled: [], scrollTo(o) { this.scrolled.push(o); }, matchMedia: () => ({ matches: false }) });

test('대상이 없으면 페이지 맨 위로 부드럽게 이동한다', () => {
  const win = plainWindow();
  assert.equal(scrollToProgress(null, win), true);
  assert.deepEqual(win.scrolled, [{ top: 0, left: 0, behavior: 'smooth' }]);
});

test('진행 카드 요소가 있으면 그 위쪽으로 이동한다', () => {
  const seen = [];
  const target = { scrollIntoView: o => seen.push(o) };
  assert.equal(scrollToProgress(target, plainWindow()), true);
  assert.deepEqual(seen, [{ behavior: 'smooth', block: 'start' }]);
});

test('움직임 줄이기를 켠 사용자에게는 즉시 이동한다', () => {
  const win = { scrolled: [], scrollTo(o) { this.scrolled.push(o); }, matchMedia: () => ({ matches: true }) };
  assert.equal(progressScrollBehavior(win), 'auto');
  const seen = [];
  scrollToProgress({ scrollIntoView: o => seen.push(o) }, win);
  scrollToProgress(null, win);
  assert.deepEqual(seen, [{ behavior: 'auto', block: 'start' }]);
  assert.deepEqual(win.scrolled, [{ top: 0, left: 0, behavior: 'auto' }]);
});

test('요소 이동이 실패해도 페이지 맨 위 이동으로 대체한다', () => {
  const win = plainWindow();
  const target = { scrollIntoView() { throw new Error('no-scroll'); } };
  assert.equal(scrollToProgress(target, win), true);
  assert.deepEqual(win.scrolled, [{ top: 0, left: 0, behavior: 'smooth' }]);
});

test('window가 없으면 이동하지 않고 false를 돌려준다', () => {
  assert.equal(scrollToProgress(null, null), false);
  const broken = { scrollTo() { throw new Error('nope'); }, matchMedia: undefined };
  assert.equal(scrollToProgress(null, broken), false);
});

test('예약 이동은 레이아웃이 반영된 다음 프레임에 실행되고 취소할 수 있다', () => {
  const frames = [];
  const win = { scrolled: [], scrollTo(o) { this.scrolled.push(o); }, matchMedia: () => ({ matches: false }), requestAnimationFrame(cb) { frames.push(cb); return frames.length; }, cancelAnimationFrame() {} };
  scheduleProgressScroll(null, win);
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(win.scrolled.length, 1);
  assert.equal(win.scrolled[0].top, 0);
});

test('스크롤 훅은 진행 상태가 켜지는 순간에만 움직인다', () => {
  assert.match(hook, /if \(!active\) return undefined;/);
  assert.match(hook, /scheduleProgressScroll\(ref \? ref\.current : null\)/);
  assert.match(hook, /\}, \[active\]\);/);
});

test('문제 만들기: 출제·채점을 시작하면 입력 폼을 접고 진행 카드를 위에 보여준다', () => {
  assert.match(page, /import \{ useProgressScroll \} from '\.\/lib\/use-progress-focus';/);
  assert.match(page, /useProgressScroll\(!!busy\);/);
  assert.match(page, /\{step==='input'&&!busy&&<>/);
  assert.match(page, /\{busy&&<div className="card loading" role="status">/);
  assert.ok(page.indexOf('{busy&&<div className="card loading"') < page.indexOf("{step==='input'&&!busy&&<>"), '진행 카드가 입력 폼보다 위에 있어야 한다');
});

test('문제 만들기: 채점이 끝나면 결과 요약이 문제 목록보다 먼저 보인다', () => {
  assert.match(page, /useProgressScroll\(!!results\);/);
  assert.match(page, /\{step==='quiz'&&quiz&&<>\{results&&<div className="card" role="status" aria-live="polite"><h2>학습 결과<\/h2>/);
  assert.ok(page.indexOf('<h2>학습 결과</h2>') < page.indexOf('const solo=q.type===\'객관식\''), '결과 요약이 문항 카드보다 위에 있어야 한다');
  assert.match(page, /답안 제출하고 채점<\/button>:<button className="secondary full" onClick=\{reset\}>새 문제 만들기<\/button>/);
});

test('문제 풀이: 풀이를 시작하면 진행 카드가 바로 보이고 풀이 결과는 위에서 시작한다', () => {
  assert.match(solver, /import \{ useProgressScroll \} from '\.\/lib\/use-progress-focus';/);
  assert.match(solver, /useProgressScroll\(!!busy\);/);
  assert.match(solver, /useProgressScroll\(step==='result'\);/);
  assert.match(solver, /\{step==='input'&&!busy&&/);
  assert.ok(solver.indexOf('{busy&&(') < solver.indexOf("{step==='input'&&!busy&&"), '진행 카드가 입력 폼보다 위에 있어야 한다');
});

test('사진 채점: 채점 중에는 진행 카드만 위에 남고 사진 입력은 접힌다', () => {
  assert.match(grader, /import \{ useProgressScroll \} from '\.\/lib\/use-progress-focus';/);
  assert.match(grader, /useProgressScroll\(busy\);/);
  assert.match(grader, /useProgressScroll\(!!result\);/);
  assert.match(grader, /hidden=\{busy \|\| !!result\}/);
  const progress = grader.indexOf('className="card loading" role="status" aria-live="polite"');
  assert.ok(progress > 0, '진행 카드가 있어야 한다');
  assert.ok(progress < grader.indexOf('<section className="card" aria-busy'), '진행 카드가 사진 입력보다 위에 있어야 한다');
  assert.match(grader, /다른 답안 채점/);
});

test('영어 학습: 진행 중이거나 새 내용이 나오면 화면 위로 이동한다', () => {
  assert.match(english, /import \{ scrollToProgress \} from "\.\/lib\/progress-focus";/);
  assert.match(english, /const \[focusTick, setFocusTick\] = useState\(0\);/);
  assert.match(english, /setFocusTick\(t => t \+ 1\);/);
  assert.match(english, /\}, \[focusTick\]\);/);
  assert.match(english, /scrollToProgress\(null\);/);
  assert.ok((english.match(/setFocusTick\(t => t \+ 1\);/g) || []).length >= 6, '요청 시작과 완료마다 초점을 옮겨야 한다');
});

test('화면 구성 요소는 스크롤을 직접 부르지 않고 공통 진행 이동만 쓴다', () => {
  for (const source of [page, solver, grader, english]) {
    assert.doesNotMatch(source, /window\.scrollTo\(/);
    assert.doesNotMatch(source, /scrollIntoView\(/);
  }
});
