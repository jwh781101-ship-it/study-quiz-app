import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const load = path => import('data:text/javascript;base64,' + Buffer.from(read(path)).toString('base64'));
// photo-tools 는 layout 을 불러오는 한 줄이 있어 시험에서는 그 줄만 빼고 읽는다(그 함수들은 따로 시험한다).
const tools = await import('data:text/javascript;base64,' + Buffer.from(read('src/app/lib/photo-tools.js').replace(/^import [^\n]*\n/gm, '')).toString('base64'));
const steps = await load('src/app/lib/steps.js');
const tools2 = read('src/app/SolveTools.js');
const hints = await load('src/app/lib/hints.js');
const solver = read('src/app/ProblemSolver.js');
const route = read('src/app/api/generate/route.js');

function pixels(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = fn(x, y); const i = (y * w + x) * 4; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255; }
  return data;
}

test('밝기와 선명도를 재서 흐리고 어두운 사진을 가려낸다', () => {
  const flat = tools.measurePixels(pixels(64, 64, () => 200), 64, 64);
  assert.equal(Math.round(flat.mean), 200);
  assert.ok(flat.lapVar < 1);
  const checker = tools.measurePixels(pixels(64, 64, (x, y) => ((x + y) % 2 ? 255 : 0)), 64, 64);
  assert.ok(checker.lapVar > 10000);
  assert.deepEqual(tools.photoWarnings({ width: 3000, height: 2000, mean: 200, lapVar: 5000 }), []);
  assert.deepEqual(tools.photoWarnings({ width: 3000, height: 2000, mean: 90, lapVar: 5000 }).map(w => w.key), ['dark']);
  assert.deepEqual(tools.photoWarnings({ width: 3000, height: 2000, mean: 200, lapVar: 30 }).map(w => w.key), ['blur']);
  assert.deepEqual(tools.photoWarnings({ width: 800, height: 600, mean: 200, lapVar: 5000 }).map(w => w.key), ['small']);
});

test('바탕 밝기 추정은 그림자 구역을 어둡게 잡고 종이 구역은 밝게 잡는다', () => {
  const data = pixels(96, 96, (x) => (x < 48 ? 120 : 220));
  const { bg, gw, gh } = tools.backgroundGrid(data, 96, 96, 16);
  assert.equal(gw * gh, bg.length);
  assert.ok(bg[0] < 150);
  assert.ok(bg[gw - 1] > 190);
});

test('답변을 문제별·단계별로 나누고 정답과 그림 해석 줄을 구분한다', () => {
  const text = '**5.** 정답: (1) X\n근거 한 줄\n\n**6.** 정답: ㄴ, ㄹ\n근거\n근거2\n\n**7.** 정답: ②\n(그림 해석: N극은 왼쪽)\n설명';
  const out = steps.splitSolutions(text);
  assert.deepEqual(out.map(s => s.label), ['5', '6', '7']);
  assert.equal(out[2].steps[0].kind, 'answer');
  assert.equal(out[2].steps[1].kind, 'figure');
  assert.equal(out[2].steps[2].kind, 'step');
});

test('풀이 안의 번호 목록은 새 문제로 나누지 않는다', () => {
  const out = steps.splitSolutions('**7.** 먼저 방향을 봅니다.\n1. N극에서 S극\n2. 전류는 위로\n정답: ②');
  assert.equal(out.length, 1);
  assert.equal(out[0].label, '7');
  assert.equal(out[0].steps.at(-1).kind, 'answer');
  assert.deepEqual(steps.splitSolutions(''), []);
  assert.equal(steps.splitSolutions('그냥 설명입니다.\n둘째 줄')[0].label, '풀이');
});

test('판독 규칙은 그림 문제를 포기하지 않고 그림 해석을 적게 하며 표시 형식은 유지한다', () => {
  assert.match(hints.UNREADABLE_INSTRUCTION, /\[확인불가: 3, 7\]/);
  assert.match(hints.UNREADABLE_INSTRUCTION, /\[불확실: 6, 8\]/);
  assert.match(hints.UNREADABLE_INSTRUCTION, /\(그림 해석: …\)/);
  assert.match(hints.UNREADABLE_INSTRUCTION, /손으로 쓴 동그라미/);
  const crop = hints.cropSupplement('7번', { brief: true });
  assert.ok(crop.startsWith('7번\n\n'));
  assert.ok(crop.includes(hints.CROP_INSTRUCTION) && crop.endsWith(hints.UNREADABLE_INSTRUCTION));
  assert.ok(hints.cropSupplement('가'.repeat(9000)).length <= 5000);
});

test('풀이 화면은 영역 선택, 촬영 점검, 단계별 보기, 다른 AI 재시도, 작은 사진 확대를 연결한다', () => {
  assert.match(solver, /import \{ CropDialog, Highlight, StepViewer \} from '\.\/SolveTools';/);
  assert.match(solver, /analyzePhoto\(blob\)/);
  assert.match(solver, /cropManyFromBlob\(blob,rect,\{enhance\}\)/);
  assert.match(solver, /cropSupplement\(text,\{brief,multi:Array\.isArray\(rect\)\}\)/);
  assert.match(solver, /engine:'alt'/);
  assert.match(solver, /out\.reason==='small'\)out=await enlargeTiles\(/);
  assert.match(solver, /\{stepMode\?<StepViewer text=\{result\.response\}\/>:<NaturalResponse text=\{result\.response\}\/>\}/);
  assert.match(solver, /<CropDialog image=\{images\[cropFor\]\}/);
});

test('다른 AI로 다시 풀기는 사진 풀이에서만 설정된 우선 엔진을 뒤집는다', () => {
  assert.match(route, /engine:operation==='photo_chat_solve'&&b\.engine==='alt'\?'alt':undefined/);
  assert.match(route, /if\(payload\.engine==='alt'&&operation==='photo_chat_solve'\)args\.preferClaude=!args\.preferClaude;/);
});

test('식·숫자·보기 번호·결론 말을 찾아 조각으로 나눈다', () => {
  const parts = steps.highlightParts('F = BIl 에서 I=2A 이고 ③ 따라서 12.5 N, 3개');
  assert.deepEqual(parts.filter(p => p.k).map(p => [p.k, p.t]), [['eq', 'F = BIl'], ['eq', 'I=2A'], ['opt', '③'], ['kw', '따라서'], ['num', '12.5 N'], ['num', '3개']]);
  assert.equal(parts.map(p => p.t).join(''), 'F = BIl 에서 I=2A 이고 ③ 따라서 12.5 N, 3개');
  assert.deepEqual(steps.highlightParts(''), []);
  assert.deepEqual(steps.highlightParts('일반 문장입니다'), [{ t: '일반 문장입니다', k: '' }]);
});

test('영역 선택은 드래그로 지정하고 자동 영역·수동 영역·전체 풀이 세 가지를 둔다', () => {
  assert.match(tools2, /onPointerDown=\{down\} onPointerMove=\{move\} onPointerUp=\{up\}/);
  assert.match(tools2, />자동 영역<\/button>/);
  assert.match(tools2, />수동 영역<\/button>/);
  assert.match(tools2, />전체 풀이<\/button>/);
  assert.match(tools2, /전체 풀이 시작/);
  assert.doesNotMatch(tools2, /위쪽 절반|가운데|아래쪽 절반/);
});

test('사진을 처음 고르면 영역 선택 창이 바로 열리고 글로 입력한 풀이도 단계별로 볼 수 있다', () => {
  assert.match(solver, /if\(images\.length===0&&arr\.length===1\)setCropFor\(0\);/);
  assert.match(solver, /setCropFor\(null\);setCropShot\(null\);start\(\)\}\}/);
  assert.match(solver, /\{canStep&&stepMode\?<StepViewer sections=\{stepSections\}\/>/);
  assert.match(solver, /function inline\(text\) \{\s*return <Highlight text=\{typeof text==='string'\?text\.replace\(\/\\\*\\\*\/g,''\):text\}\/>;/);
});

test('이어진 식은 하나로 묶어 강조한다', () => {
  const eq = steps.highlightParts('양변에서 3을 빼면 2x = 11 - 3 = 8 이 됩니다.').filter(p => p.k === 'eq').map(p => p.t);
  assert.deepEqual(eq, ['2x = 11 - 3 = 8']);
  assert.deepEqual(steps.highlightParts('x = 8 ÷ 2 = 4 입니다').filter(p => p.k === 'eq').map(p => p.t), ['x = 8 ÷ 2 = 4']);
});

test('여러 장은 사진마다 영역/전체를 정해 두고 한 번에 풀이를 요청한다', () => {
  assert.match(solver, /const applyCrop=async\(index,rect,enhance\)=>/);
  assert.match(solver, /cropped:true,origPreview:o\.preview,origSource:o\.source,origBase64:o\.base64,origType:o\.type/);
  assert.match(solver, /const resetFull=index=>/);
  assert.match(solver, /images\.length>1\?applyCrop\(cropFor,rect,enh\):solveCrop\(cropFor,rect,enh\)/);
  assert.match(solver, /withCropNote\(body\),data=>\{if\(photo\)/);
  assert.match(solver, /if\(imgs\.some\(im=>im\.cropped\)\)return;/);
  assert.match(solver, /장 한 번에 풀이 요청/);
  assert.match(tools2, /multi \? '이 영역으로 정하기' : '이 영역만 풀기'/);
  assert.match(tools2, /multi \? '전체 풀이로 정하기' : '전체 풀이 시작'/);
});

test('빨간 박스는 끌어 옮기고 모서리로 크기를 바꾸며 인식된 문제는 눌러서 고른다', () => {
  assert.match(tools2, /d\.mode = 'resize'/);
  assert.match(tools2, /d\.mode = 'move'/);
  assert.match(tools2, /HANDLE_PX/);
  assert.match(tools2, /operation: 'locate'/);
  assert.match(tools2, /const hit = pickAt\(d\.p0\)/);
  assert.match(tools2, /className="crop-handle"/);
  assert.doesNotMatch(tools2, /위쪽 절반|가운데|아래쪽 절반/);
});

test('문제 자동 인식은 한 장만 받아 0~1 비율 영역으로 정리하고 1/4회만 쓴다', () => {
  assert.match(route, /operation==='locate'\)\{if\(!Array\.isArray\(b\.images\)\|\|b\.images\.length!==1\)/);
  assert.match(route, /operation==='grade'\|\|operation==='locate'\?1:undefined/);
  assert.match(route, /if\(operation==='locate'\)result=await locateProblems\(payload,controller\);/);
  assert.match(route, /const locateSchema=obj\(\{problems:arr\(obj\(\{label:str,x:\{type:'number'\},y:\{type:'number'\},w:\{type:'number'\},h:\{type:'number'\}\}\)\)\}\);/);
});

test('수동 영역에서는 자동 인식 박스와 번호 버튼을 보이지 않는다', () => {
  assert.match(tools2, /const auto = mode === 'auto';/);
  assert.match(tools2, /const list = auto \? base : \[\];/);
  assert.match(tools2, /\{auto && <div className="crop-chips"/);
  assert.match(tools2, /thumbForLocate\(blob\)/);
  assert.match(tools2, /setMode\('manual'\)/);
  assert.match(read('src/app/lib/photo-tools.js'), /export async function thumbForLocate\(blob, \{ edge = 1024, quality = 0\.7 \} = \{\}\)/);
});

test('문제 영역 찾기는 느린 Gemini 대신 Claude를 바로 쓰고 사용량 확인과 동시에 시작한다', () => {
  assert.match(route, /const LOCATE_MODEL=\(process\.env\.LOCATE_CLAUDE_MODEL\|\|'claude-sonnet-5-5'\)\.trim\(\);/);
  assert.match(route, /maxTokens:900,effort:'low',model:LOCATE_MODEL,skipGemini:true/);
  assert.match(route, /if\(operation==='locate'\)\{early=runOperation\(operation,payload,controller,start\);early\.catch\(\(\)=>\{\}\);\}/);
  assert.match(route, /catch\(e\)\{if\(early\)controller\.abort\(\);throw e;\}/);
  assert.match(route, /const result=early\?await early:await runOperation\(operation,payload,controller,start\);/);
  assert.match(read('src/app/lib/ai-server.js'), /if\(g&&!args\.skipGemini\)\{/);
});

test('자동 영역은 폰이 바로 찾아 무료로 보여 주고 AI는 버튼을 눌렀을 때만 부른다', () => {
  assert.match(tools2, /thumbForLocate\(blob\)\n\s+\.then\(thumb => aiRequest\(\{ operation: 'locate', images: \[thumb\] \}, ctrl\.signal\)\)/);
  assert.match(tools2, /detectBlocks\(blob\)\.then\(list =>/);
  assert.match(tools2, /const base = useAi \? ai : \(Array\.isArray\(found\) \? found : \[\]\);/);
  assert.match(tools2, /if \(!aiOn\) \{ setAi\(null\); return undefined; \}/);
  assert.match(tools2, /onClick=\{\(\) => setAiOn\(true\)\}>AI로 더 정확히 찾기 \(사용량 1\/4회\)/);
  assert.match(tools2, /폰 인식\(무료\)/);
  assert.match(tools2, /AI 다시 시도/);
  assert.doesNotMatch(tools2, /AI로 번호 찾기/);
  const pt = read('src/app/lib/photo-tools.js');
  assert.match(pt, /export async function detectBlocks\(blob\)/);
  assert.match(pt, /detectFromGray\(gray, W, H\)/);
});

test('찾은 영역에는 번호 줄이 잘리지 않게 위아래·좌우 여유를 준다', () => {
  assert.match(route, /const px=Math\.max\(0,x-0\.01\),py=Math\.max\(0,y-0\.012\);/);
  assert.match(route, /h:r3\(Math\.min\(1-py,h\+0\.022\+\(y-py\)\)\)/);
});

test('구역을 여러 개 골라 위에서 아래로 이어 붙여 한 번에 푼다', () => {
  assert.match(tools2, /const \[picks, setPicks\] = useState\(\[\]\)/);
  assert.match(tools2, /const selectProblem = \(p, curRect = rect\) =>/);
  assert.match(tools2, /if \(isOn\(p\)\) \{/);
  assert.match(tools2, /aria-pressed=\{isOn\(p\)\}/);
  assert.match(tools2, /const ready = !full && !dragging && \(multiPick \|\| /);
  assert.match(tools2, /onConfirm\(multiPick \? orderedRects : rect, enhance\)/);
  assert.match(tools2, /'선택한 ' \+ picks\.length \+ '개 영역 풀기'/);
  assert.match(tools2, /multiPick && !full && picks\.map\(q =>/);
  const pt = read('src/app/lib/photo-tools.js');
  assert.match(pt, /export async function cropManyFromBlob\(blob, rects, /);
  assert.match(pt, /if \(list\.length <= 1\) return cropFromBlob\(/);
  assert.match(pt, /count: parts\.length/);
  const multi = hints.cropSupplement('7번', { multi: true });
  assert.ok(multi.includes(hints.CROP_INSTRUCTION) && multi.includes(hints.MULTI_CROP_INSTRUCTION) && multi.endsWith(hints.UNREADABLE_INSTRUCTION));
  assert.ok(!hints.cropSupplement('7번').includes(hints.MULTI_CROP_INSTRUCTION));
  assert.ok(hints.cropSupplement('가'.repeat(9000), { multi: true }).length <= 5000);
  assert.match(solver, /cropSupplement\(text,\{brief:brief,multi:|cropSupplement\(text,\{brief,multi:/);
});
