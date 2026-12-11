import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const page=fs.readFileSync(new URL('../src/app/page.js',import.meta.url),'utf8');
const solver=fs.readFileSync(new URL('../src/app/ProblemSolver.js',import.meta.url),'utf8');
const wrong=fs.readFileSync(new URL('../src/app/WrongNote.js',import.meta.url),'utf8');
const styles=fs.readFileSync(new URL('../src/app/student.css',import.meta.url),'utf8');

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
 assert.match(page,/q\.type==='단답형'\?<input className=\{'input ans-field'/);
 assert.match(page,/:<textarea className=\{'ans-field'/);
});

test('English type selector is only shown for the mixed question type',()=>{
 assert.match(page,/subject==='영어'&&questionType==='mixed'/);
});

test('graded cards split into correct, wrong and neutral tones',()=>{
 assert.match(page,/const tone=v==='정답'\?'correct':v==='오답'\|\|v==='부분정답'\?'wrong':v\?'neutral':''/);
 assert.match(page,/className=\{'card q-card'\+\(tone\?' q-'\+tone:''\)\}/);
 assert.match(page,/className=\{'verdict verdict-'\+tone\}>\{v\}<\/span>/);
 assert.match(page,/className=\{'answer answer-'\+tone\}/);
});

test('wrong cards and their solution carry a red accent, correct ones stay green',()=>{
 assert.match(styles,/\.q-card\.q-wrong\{[^}]*border:1\.5px solid #efa9a4[^}]*background:#fff6f4/);
 assert.match(styles,/\.q-card\.q-correct\{[^}]*border:1px solid #c3e6d3/);
 assert.match(styles,/\.answer\.answer-wrong\{[^}]*border-left:4px solid #bf2318/);
 assert.match(styles,/\.answer\.answer-correct\{[^}]*border-left:4px solid #0f7a55/);
 assert.match(styles,/\.solution\{[^}]*border-left:4px solid #d33f31[^}]*background:#fff0ee/);
 assert.match(styles,/\.solution-title\{[^}]*color:#bf2318/);
 assert.match(styles,/\.answer-correct \.solution\{[^}]*background:#eefaf3/);
});

test('graded multiple-choice options mark my wrong pick red and the key blue without fading',()=>{
 assert.match(page,/const state=!results\?'':isKey\?'correct':mine\?'wrong':''/);
 assert.match(page,/const badge=!results\?'':isKey&&mine\?'내 답 · 정답':isKey\?'정답':mine\?'내 답':''/);
 assert.match(page,/disabled=\{!!results\} className=\{'option'\+\(mine\?' selected':''\)\+\(state\?' opt-'\+state:''\)\}/);
 assert.match(page,/<span className="opt-badge">\{badge\}<\/span>/);
 assert.match(styles,/\.q-card \.option:disabled\{opacity:1/);
 assert.match(styles,/\.option\.opt-wrong[^{]*\{[^}]*border:1\.5px solid #d0382b/);
 assert.match(styles,/\.option\.opt-correct[^{]*\{[^}]*border:1\.5px solid #4c63df/);
});

test('choice items show only the solution below the options',()=>{
 assert.match(page,/\{results&&\(solo\?solution:/);
 assert.match(page,/const solo=q\.type==='객관식'/);
 assert.match(styles,/\.solution\.solution-solo\{/);
});

test('short and essay answer fields carry the grading tone',()=>{
 assert.match(page,/className=\{'input ans-field'\+\(fieldTone\?' ans-field-'\+fieldTone:''\)\}/);
 assert.match(page,/className=\{'ans-field'\+\(fieldTone\?' ans-field-'\+fieldTone:''\)\}/);
 assert.match(styles,/\.ans-field-wrong:disabled\{[^}]*border:1\.5px solid #d0382b/);
 assert.match(styles,/\.ans-field-correct:disabled\{[^}]*border:1\.5px solid #2fa47a/);
});

test('result block titles the solution and no longer repeats the answer rows',()=>{
 assert.match(page,/className="solution-title">풀이 · 해설<\/p><p className="solution-body">\{q\.explanation\}<\/p>/);
 assert.match(page,/className="solution-source">자료 근거/);
 assert.doesNotMatch(page,/answer-row/);
 assert.doesNotMatch(page,/answer-label/);
 assert.doesNotMatch(page,/해설: \{q\.explanation\}/);
});

test('wrong note shows the correct answer for short and essay items',()=>{
 assert.match(wrong,/!item\.options/);
 assert.match(wrong,/item\.answer/);
 assert.match(wrong,/item\.myAnswer/);
});

test('결과 카드·채점 안내·복습 문구·통계 라벨의 어순과 표현',()=>{
 assert.match(page,/quiz\.questions\.length\}문제 중 \{quiz\.questions\.filter\(q=>results\[q\.id\]\?\.result==='정답'\)\.length\}문제 정답/);
 assert.match(page,/quiz\.questions\.some\(q=>q\.type==='서술형'\)&&scoredScores\.length>0/);
 assert.match(page,/평균 \{Math\.round\(scoreSum\/scoredScores\.length\)\}점 · 총점 \{scoreSum\}점 \/ \{scoredScores\.length\*100\}점/);
 assert.match(page,/busy\.includes\('채점'\) \? '화면을 떠나도 채점은 계속되고, 돌아오면 결과를 보여드려요\.'/);
 assert.match(wrong,/다음 복습은 내일 나와요\./);
 assert.match(wrong,/다음 복습은 ' \+ daysBetween\(dateKey\(\), info\.nextDue\) \+ '일 뒤에 나와요\.'/);
 assert.doesNotMatch(wrong,/내일에/);
 const stats=fs.readFileSync(new URL('../src/app/StudyStats.js',import.meta.url),'utf8');
 assert.match(stats,/\{data\.total\}문제 · 정답 \{data\.correct\}개/);
});

test('개인정보처리방침과 약관에 사업자 정보와 아이디 가입이 반영된다',()=>{
 const privacy=fs.readFileSync(new URL('../src/app/privacy/page.js',import.meta.url),'utf8');
 const terms=fs.readFileSync(new URL('../src/app/terms/page.js',import.meta.url),'utf8');
 assert.match(privacy,/사업자등록번호: 414-05-69130/);
 assert.match(privacy,/상호: 워니메이커스/);
 assert.match(privacy,/경기도 하남시 미사강변대로 270/);
 assert.match(privacy,/통신판매업 신고번호: 신고 진행 중/);
 assert.match(terms,/아이디 만들기\(이메일 없이 가입\)/);
 assert.doesNotMatch(terms,/회원가입은 Google 로그인으로 이루어지며/);
});
