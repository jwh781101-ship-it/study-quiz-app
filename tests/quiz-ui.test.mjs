import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const page=fs.readFileSync(new URL('../src/app/page.js',import.meta.url),'utf8');
const solver=fs.readFileSync(new URL('../src/app/ProblemSolver.js',import.meta.url),'utf8');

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
