import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const page = read('src/app/page.js');
const wrong = read('src/app/WrongNote.js');
const solver = read('src/app/ProblemSolver.js');
const cards = read('src/app/Flashcards.js');
const css = read('src/app/student.css');

test('오답보관함에 오늘의 복습 배너와 복습 세션이 있고 결과를 바로 저장한다', () => {
  assert.match(wrong, /import \{[^}]*pickSession[^}]*scheduleReview[^}]*\} from '\.\/lib\/review'/);
  assert.match(wrong, /aria-label="오늘의 오답 복습"/);
  assert.match(wrong, /<button className="primary" onClick=\{startReview\}>복습 시작<\/button>/);
  assert.match(wrong, /localStorage\.setItem\('wrongNote', JSON\.stringify\(updated\)\); itemsRef\.current = updated; setItems\(updated\); setStorageWarning\(''\); queueStudyPush\(\)/);
  assert.match(wrong, /dueLabel\(item, today\)/);
});

test('틀린 문제는 복습 끝에 한 번 더 보여 주되 일정에는 반영하지 않는다', () => {
  assert.match(wrong, /if \(!entry\.retry\) \{/);
  assert.match(wrong, /\[\.\.\.prev, \{ id: entry\.id, retry: true \}\]/);
});

test('홈에 오늘 복습 안내와 암기 카드 진입점이 있다', () => {
  assert.match(page, /countDueInStorage\(localStorage\)/);
  assert.match(page, /className="home-review" aria-label="오늘의 복습"/);
  assert.match(page, /\['cards','암기 카드','핵심만 뽑아 외우고 복습'\]/);
  assert.match(page, /screen==='cards'\?<Flashcards /);
});

test('문제 만들기에서 암기 카드 방식을 고르면 단답식 카드용 출제로 보내고 덱으로 저장한다', () => {
  assert.match(page, /const CARD_DIRECTION=/);
  assert.match(page, /direction:cardMode\?\(CARD_DIRECTION\+direction\)\.slice\(0,500\):direction/);
  assert.match(page, /\[\[false,'문제 풀기'\],\[true,'암기 카드'\]\]/);
  assert.match(page, /if\(cardMode\)\{const d=saveCardDeck\(data,/);
  assert.match(page, /cards:cardMode\}\}\);/);
  assert.match(page, /if\(out\.job\?\.meta\?\.cards\)/);
  assert.match(page, /\{!cardMode&&<div className="field"><span className="label">문제 유형/);
});

test('암기 카드 화면은 이 기기에 저장하고 복습 일정을 반영한다', () => {
  assert.match(cards, /writeStored\(DECK_KEY, next\)/);
  assert.match(cards, /reviewCard\(current, cardId, correct, dateKey\(\)\)/);
  assert.match(cards, /오답으로 카드 만들기/);
  assert.match(cards, /className=\{'fc-face' \+ \(flipped \? ' back' : ''\)\}/);
  assert.match(cards, /if \(!entry\.retry\) \{/);
});

test('풀이 도우미에 힌트 한 단계씩 모드가 있고 풀이 전체는 마지막 힌트 뒤에만 요청한다', () => {
  assert.match(solver, /힌트 한 단계씩/);
  assert.match(solver, /ladderSupplement\(text\)/);
  assert.match(solver, /parseLadderHints\(result\.response\)/);
  assert.match(solver, /\{!done&&<button className="primary full" onClick=\{\(\)=>setShown\(shown\+1\)\}>다음 힌트 보기<\/button>\}/);
  assert.match(solver, /\{done&&!full&&<button className="secondary full" disabled=\{busy\} onClick=\{onFull\}>/);
  assert.match(solver, /hintOnly&&ladder/);
});

test('힌트 한 단계씩 요청은 답이 담긴 스트리밍 글을 화면에 흘리지 않는다', () => {
  assert.match(solver, /draft\?\.status==='streaming'&&draft\.text&&!hideStream/);
  assert.match(solver, /draft\?\.status==='interrupted'&&draft\.text&&!hideStream/);
  assert.match(solver, /setHideStream\(!!opts\.ladder\)/);
  assert.match(solver, /meta:\{hintOnly:body\.hintOnly,ladder:!!opts\.ladder,/);
});

test('복습 화면 스타일이 있다', () => {
  for (const selector of ['.home-review', '.rv-banner', '.rv-opt.ok', '.fc-face', '.ladder-list']) assert.ok(css.includes(selector), selector);
});
