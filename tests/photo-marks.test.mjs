import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const code=fs.readFileSync(new URL('../src/app/lib/photo-marks.js',import.meta.url),'utf8');
const marks=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const {validBox,numberMarkKind,hasChoiceMark,gradeCounts,buildMarks,marksSummary,handEllipse,slashPath,choiceBoxOf}=marks;

const size={width:1200,height:1600};
const numberBox={x:.1,y:.2,width:.05,height:.03};
const box={x:.2,y:.3,width:.12,height:.03};
const item=(extra={})=>({number:'3',pageIndex:0,status:'correct',studentAnswer:'②',correctAnswer:'②',explanation:'풀이',confident:true,studentAnswerState:'present',correctAnswerKnown:true,questionType:'multiple_choice',numberBoxCertain:true,answerBoxCertain:true,correctChoiceCertain:true,questionNumberBox:numberBox,answerBox:box,correctChoiceBox:box,...extra});

test('box validation rejects malformed, out of bounds and oversized regions',()=>{
 assert.equal(validBox(numberBox,0.2,0.12),true);
 for(const bad of [null,{},[1,2],{x:-0.1,y:.2,width:.05,height:.03},{x:.1,y:.2,width:0,height:.03},{x:.9,y:.2,width:.2,height:.03},{x:.1,y:.2,width:'0.05',height:.03},{x:.1,y:.2,width:.3,height:.03}]) assert.equal(validBox(bad,0.2,0.12),false);
});

test('question numbers get a circle only for correct and a slash for wrong or blank',()=>{
 assert.equal(numberMarkKind(item()),'circle');
 assert.equal(numberMarkKind(item({status:'incorrect'})),'slash');
 assert.equal(numberMarkKind(item({status:'unanswered',confident:false,studentAnswer:'',studentAnswerState:'blank'})),'slash');
 assert.equal(numberMarkKind(item({status:'unclear',confident:false})),null);
 assert.equal(numberMarkKind(item({questionNumberBox:null})),null);
 assert.equal(numberMarkKind(item({questionNumberBox:{x:.1,y:.2,width:.4,height:.3}})),null);
});

test('correct answer check appears on request or for a wrong answer with a known location',()=>{
 assert.equal(hasChoiceMark(item()),false);
 assert.equal(hasChoiceMark(item(),true),true);
 assert.equal(hasChoiceMark(item({status:'incorrect'})),true);
 assert.equal(hasChoiceMark(item({status:'unanswered',confident:false}),true),true);
 assert.equal(hasChoiceMark(item({status:'incorrect',correctChoiceBox:null})),false);
 assert.equal(hasChoiceMark(item({status:'incorrect',correctAnswer:''})),false);
 assert.equal(choiceBoxOf(item({correctChoiceBox:{x:.2,y:.3,width:.5,height:.4}})),null);
});

test('marks draw a big circle at the number for a correct answer and no slash',()=>{
 const list=buildMarks({results:[item()]},size);
 assert.equal(list.length,1);
 const mark=list[0];
 assert.equal(mark.kind,'number');
 assert.equal(mark.mark,'circle');
 assert.equal(mark.paths.length,3);
 assert.ok(mark.paths.every(p=>/^M [-\d.]+ [-\d.]+ C/.test(p.d)));
 assert.ok(mark.paths.every(p=>!p.d.includes('NaN')));
 // 사진의 번호 상자 중심(120, 328) 부근에서 시작한다.
 const first=mark.paths[0].d.match(/^M ([-\d.]+) ([-\d.]+)/).slice(1).map(Number);
 assert.ok(Math.hypot(first[0]-120,first[1]-328) < 70);
});

test('wrong and blank answers get a bold slash across the number',()=>{
 const wrong=buildMarks({results:[item({status:'incorrect'})]},size)[0];
 assert.equal(wrong.mark,'slash');
 assert.ok(wrong.paths[0].width >= 3);
 const blank=buildMarks({results:[item({status:'unanswered',confident:false,studentAnswer:'',studentAnswerState:'blank',correctAnswer:'②'})]},size);
 const numbers=blank.filter(m=>m.kind==='number');
 assert.equal(numbers.length,1);
 assert.equal(numbers[0].mark,'slash');
 assert.ok(blank.some(m=>m.kind==='choice'));
});

test('unclear answers are never slashed as wrong',()=>{
 const list=buildMarks({results:[item({status:'unclear',confident:false})]},size);
 assert.equal(list.filter(m=>m.kind==='number').length,0);
 assert.ok(list.some(m=>m.kind==='choice'));
});

test('selecting a question reveals the correct symbol check and a red answer badge',()=>{
 const plain=buildMarks({results:[item()]},size,null);
 assert.equal(plain.filter(m=>m.kind==='choice').length,0);
 const selected=buildMarks({results:[item()]},size,0);
 const check=selected.find(m=>m.kind==='choice');
 assert.ok(check && check.paths.length===3);
 const badge=selected.find(m=>m.kind==='badge');
 assert.ok(badge);
 assert.equal(badge.badge.label,'정답 ②');
 assert.ok(badge.badge.x>=0&&badge.badge.y>=0);
 assert.ok(badge.badge.x+badge.badge.w<=size.width+0.5);
 assert.ok(badge.badge.y+badge.badge.h<=size.height+0.5);
});

test('badge falls back near the question area when the number location is unknown',()=>{
 const selected=buildMarks({results:[item({questionNumberBox:null,status:'subjective'})]},size,0);
 const badge=selected.find(m=>m.kind==='badge');
 assert.ok(badge);
 assert.ok(badge.badge.x>=0&&badge.badge.x+badge.badge.w<=size.width+0.5);
});

test('marks are deterministic, finite and stay inside the requested limits',()=>{
 assert.deepEqual(buildMarks({results:[item(),item({status:'incorrect'})]},size,1),buildMarks({results:[item(),item({status:'incorrect'})]},size,1));
 for(const list of [buildMarks({results:[item(),item({status:'incorrect'}),item({status:'unanswered',confident:false})]},size,2)]){
  for(const mark of list) for(const p of mark.paths){
   assert.ok(!/NaN|Infinity/.test(p.d));
   assert.ok(Number.isFinite(p.width)&&p.width>0);
   assert.ok(p.opacity>0&&p.opacity<=1);
  }
 }
});

test('neighboring numbers keep the circle from swallowing the next question',()=>{
 const close={x:.1,y:.25,width:.05,height:.03};
 const list=buildMarks({results:[item(),item({number:'4',questionNumberBox:close})]},size);
 const circle=list.find(m=>m.kind==='number'&&m.itemIndex===0);
 // 반지름은 이웃 번호 간격의 절반을 넘지 않는다.
 const start=circle.paths[0].d.match(/^M ([-\d.]+) ([-\d.]+)/).slice(1).map(Number);
 const cx=120,cy=328;
 assert.ok(Math.hypot(start[0]-cx,start[1]-cy) <= 90);
});

test('the photo itself is not a click target: only the question list selects a question',()=>{
 // 사진 속 문제 영역을 누르던 hitBoxes 는 제거됐고, 목록에서 고른 문항만 표시가 바뀐다.
 assert.equal(marks.hitBoxes,undefined);
 const plain=buildMarks({results:[item(),item({number:'4'})]},size);
 const selected=buildMarks({results:[item(),item({number:'4'})]},size,1);
 assert.equal(plain.filter(m=>m.kind==='badge').length,0);
 assert.equal(selected.filter(m=>m.kind==='badge').length,1);
 assert.equal(selected.find(m=>m.kind==='badge').itemIndex,1);
});

test('counts and summary describe correct, wrong, blank and unclear items',()=>{
 const counts=gradeCounts([{status:'correct'},{status:'incorrect'},{status:'unanswered'},{status:'unclear'},{status:'correct'},{}]);
 assert.deepEqual(counts,{total:6,correct:2,incorrect:1,unanswered:1,unclear:1});
 assert.equal(marksSummary({total:0,correct:0,incorrect:0,unanswered:0,unclear:0}),'표시할 채점 결과가 없어요');
 assert.equal(marksSummary(counts),'정답 2 · 오답 1 · 미작성 1 · 확인 필요 1');
});

test('path helpers produce smooth strokes with a closing overlap',()=>{
 const ellipse=handEllipse(100,100,50,40,3);
 assert.match(ellipse,/^M /);
 assert.ok(!ellipse.includes('NaN'));
 const slash=slashPath(100,100,40,40,3,0);
 assert.match(slash,/^M [-\d.]+ [-\d.]+ Q /);
 assert.notEqual(slash,slashPath(100,100,40,40,3,1));
});
