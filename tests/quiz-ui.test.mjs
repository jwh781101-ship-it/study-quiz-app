import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const page=fs.readFileSync(new URL('../src/app/page.js',import.meta.url),'utf8');
const solver=fs.readFileSync(new URL('../src/app/ProblemSolver.js',import.meta.url),'utf8');
const wrong=fs.readFileSync(new URL('../src/app/WrongNote.js',import.meta.url),'utf8');

test('photo quiz input has a single in-app mode with no model-name choice',()=>{
 assert.doesNotMatch(page,/클로드/);
 assert.doesNotMatch(page,/사진 출제 방식/);
 assert.doesNotMatch(page,/photo_chat_quiz/);
 assert.doesNotMatch(page,/앱에서 선택·채점/);
});

test('photo quiz still builds in-app graded questions',()=>{
 assert.match(page,/operation:'quiz_photos'/);
 assert.match(page,/answers\[q\.id\]===q\.answer/);
});

test('question count selector offers 15, 20, 25 and 30',()=>{
 assert.match(page,/\[3,4,5,6,7,8,9,10,15,20,25,30\]\.map\(n=><option/);
});

test('answer sections do not name the model',()=>{
 assert.doesNotMatch(solver,/클로드/);
 assert.match(solver,/'사진 풀이 답변'/);
});

test('question type selector offers mixed, choice, short and essay',()=>{
 assert.match(page,/문제 유형/);
 for(const label of ['섞어서','객관식','단답식','서술형'])assert.ok(page.includes(label),label);
 assert.match(page,/\[\['mixed','섞어서'\],\['choice','객관식'\],\['short','단답식'\],\['essay','서술형'\]\]/);
 assert.match(page,/aria-pressed=\{questionType===v\}/);
});

test('text and photo quiz requests carry the selected question type',()=>{
 assert.match(page,/questionCount:Number\(questionCount\),englishType,questionType\}/);
 assert.match(page,/photo\?\{operation:'quiz_photos'/);
 assert.match(page,/settings\}/);
});

test('short answers use a single-line input and essays keep the textarea',()=>{
 assert.match(page,/q\.type==='단답형'\?<input className="input"/);
 assert.match(page,/:<textarea aria-label=/);
});

test('English type selector is only shown for the mixed question type',()=>{
 assert.match(page,/subject==='영어'&&questionType==='mixed'/);
});

test('wrong note shows the correct answer for short and essay items',()=>{
 assert.match(wrong,/!item\.options/);
 assert.match(wrong,/item\.answer/);
 assert.match(wrong,/item\.myAnswer/);
});
