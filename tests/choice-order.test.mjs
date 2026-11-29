import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=new URL('../',import.meta.url);
const serverCode=fs.readFileSync(new URL('src/app/lib/ai-server.js',root),'utf8').replace(/^import[^\n]+\n/,'const createClient=(...a)=>globalThis.__client(...a);\n');
const server=await import('data:text/javascript;base64,'+Buffer.from(serverCode).toString('base64'));
const {balanceChoiceAnswers,stripChoiceLabel,CHOICE_LABELS,MAX_QUIZ_QUESTIONS}=server;
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const body=x=>stripChoiceLabel(x);
const mc=(id,body0='산소',answerIndex=0)=>({id,type:'객관식',question:'문제 '+id,options:['① 산소','② 물','③ 포도당','④ 빛','⑤ 질소'],answer:['① 산소','② 물','③ 포도당','④ 빛','⑤ 질소'][answerIndex],explanation:'광합성에서 산소를 생성한다.'});
const position=(q)=>q.options.indexOf(q.answer)+1;

test('choices are relabeled in order and the answer follows its text',()=>{
 const questions=[mc(1)];
 balanceChoiceAnswers(questions,seeded(7));
 const q=questions[0];
 assert.deepEqual(q.options.map(o=>o[0]),[...CHOICE_LABELS]);
 assert.deepEqual(q.options.map(body).sort(),['빛','산소','물','질소','포도당'].sort());
 assert.ok(q.options.includes(q.answer));
 assert.equal(body(q.answer),'산소');
 assert.equal(position(q),q.options.findIndex(o=>body(o)==='산소')+1);
});

test('a set of five places the answer at every position exactly once',()=>{
 const questions=Array.from({length:5},(_,i)=>mc(i+1));
 balanceChoiceAnswers(questions,seeded(11));
 assert.deepEqual(questions.map(position).sort(),[1,2,3,4,5]);
});

test('twelve questions spread over positions within one of each other',()=>{
 const questions=Array.from({length:12},(_,i)=>mc(i+1));
 balanceChoiceAnswers(questions,seeded(3));
 const counts=[1,2,3,4,5].map(n=>questions.filter(q=>position(q)===n).length);
 assert.ok(Math.max(...counts)-Math.min(...counts)<=1,counts.join(','));
});

test('answers are not concentrated on the first position over many runs',()=>{
 const random=seeded(99),counts=[0,0,0,0,0];
 for(let i=0;i<200;i++){const questions=[mc(1)];balanceChoiceAnswers(questions,random);counts[position(questions[0])-1]++;}
 for(const count of counts)assert.ok(count>15,counts.join(','));
});

test('distractor order also varies while contents stay the same',()=>{
 const seen=new Set();
 for(let i=0;i<8;i++){const questions=[mc(1)];balanceChoiceAnswers(questions,seeded(i+1));seen.add(questions[0].options.map(body).join('|'));}
 assert.ok(seen.size>1);
});

test('explanation choice numbers are rewritten with the same move',()=>{
 const questions=[{...mc(1),explanation:'정답은 ① 산소이고 ② 물은 아니다.'}];
 balanceChoiceAnswers(questions,seeded(5));
 const q=questions[0];
 const shown=q.explanation.match(/[①②③④⑤]/g);
 assert.equal(shown[0],q.answer[0]);
 assert.equal(shown[1],q.options.find(o=>body(o)==='물')[0]);
});

test('short answer and essay questions are untouched',()=>{
 const questions=[{id:1,type:'서술형',question:'설명하세요',options:null,answer:'산소',explanation:'해설'}];
 balanceChoiceAnswers(questions,seeded(1));
 assert.deepEqual(questions[0],{id:1,type:'서술형',question:'설명하세요',options:null,answer:'산소',explanation:'해설'});
});

test('numbered options are relabeled to circled numbers',()=>{
 const questions=[{id:1,type:'객관식',question:'수도?',options:['1. 서울','2. 부산','3. 대구'],answer:'2. 부산',explanation:''}];
 balanceChoiceAnswers(questions,seeded(2));
 assert.deepEqual(questions[0].options.map(o=>o[0]),['①','②','③']);
 assert.equal(body(questions[0].answer),'부산');
});

test('decimal numbers are not mistaken for option labels',()=>{
 assert.equal(stripChoiceLabel('2.5배'),'2.5배');
 assert.equal(stripChoiceLabel('① 산소'),'산소');
 assert.equal(stripChoiceLabel('3) 대구'),'대구');
});

test('duplicate, blank or unknown answers are left as they are',()=>{
 for(const question of [
  {...mc(1),options:['① 산소','② 산소','③ 물','④ 빛','⑤ 질소'],answer:'① 산소'},
  {...mc(2),options:['① ','② 물','③ 포도당','④ 빛','⑤ 질소'],answer:'② 물'},
  {...mc(3),answer:'① 없는 답'}
 ]){
  const questions=[question],before=JSON.parse(JSON.stringify(question));
  balanceChoiceAnswers(questions,seeded(4));
  assert.deepEqual(questions[0],before);
 }
});

test('question count ceiling is 30',()=>{assert.equal(MAX_QUIZ_QUESTIONS,30);});
