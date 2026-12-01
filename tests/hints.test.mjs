import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const code = fs.readFileSync(new URL('src/app/lib/hints.js', root), 'utf8');
const h = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

test('힌트 머리글로 나뉜 답변을 힌트 목록으로 바꾼다', () => {
  const text = '힌트 1: 먼저 주어진 조건을 정리해 보세요.\n\n힌트 2: 두 식을 연립해 보세요.\n\n힌트 3: 구한 값을 원래 식에 대입해 확인하세요.';
  assert.deepEqual(h.parseLadderHints(text), ['먼저 주어진 조건을 정리해 보세요.', '두 식을 연립해 보세요.', '구한 값을 원래 식에 대입해 확인하세요.']);
});

test('굵은 글씨와 제목 형식의 머리글도 인식한다', () => {
  const bold = '**힌트 1:** 첫째\n**힌트 2:** 둘째';
  assert.deepEqual(h.parseLadderHints(bold), ['첫째', '둘째']);
  const heading = '안내 문장\n### 힌트 1\n첫째 내용\n### 힌트 2\n둘째 내용\n### 힌트 3\n셋째 내용\n---';
  assert.deepEqual(h.parseLadderHints(heading), ['첫째 내용', '둘째 내용', '셋째 내용']);
  assert.deepEqual(h.parseLadderHints('- 힌트1) 가\n- 힌트2) 나'), ['가', '나']);
});

test('번호가 1부터 이어지지 않거나 힌트가 하나뿐이면 나누지 않는다', () => {
  assert.equal(h.parseLadderHints('힌트 1: 하나만'), null);
  assert.equal(h.parseLadderHints('힌트 2: 둘\n힌트 3: 셋'), null);
  assert.equal(h.parseLadderHints('힌트 1: 가\n힌트 3: 다'), null);
  assert.equal(h.parseLadderHints('힌트 1:\n힌트 2: 나'), null);
  assert.equal(h.parseLadderHints('그냥 설명입니다.'), null);
  assert.equal(h.parseLadderHints(''), null);
  assert.equal(h.parseLadderHints(null), null);
});

test('문장 중간에 나온 힌트라는 말은 머리글로 보지 않는다', () => {
  assert.equal(h.parseLadderHints('이 문제의 힌트 1번은 중요합니다. 힌트 2번도 그렇습니다.'), null);
});

test('힌트 형식 지시는 사용자 입력 뒤에 붙고 서버 한도 5,000자를 넘지 않는다', () => {
  const short = h.ladderSupplement('33번만');
  assert.ok(short.startsWith('33번만\n\n'));
  assert.ok(short.endsWith(h.LADDER_INSTRUCTION));
  assert.equal(h.ladderSupplement('').trim(), h.LADDER_INSTRUCTION);
  const long = h.ladderSupplement('가'.repeat(9000));
  assert.ok(long.length <= 5000);
  assert.ok(long.endsWith(h.LADDER_INSTRUCTION));
  assert.match(h.LADDER_INSTRUCTION, /정답과 최종 결과는 절대 알려주지/);
});

test('글로 입력한 문제의 구조화된 힌트를 꺼낸다', () => {
  assert.deepEqual(h.structuredHints({ hint1: ' 하나 ', hint2: '둘', hint3: '' }), ['하나', '둘']);
  assert.deepEqual(h.structuredHints(null), []);
  assert.deepEqual(h.structuredHints({ hint1: 3 }), []);
});
