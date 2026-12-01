// 문제 풀이 도우미의 '힌트 한 단계씩' 보기: 사진 풀이의 자연어 답변을 힌트 단계로 나누고 요청 문장을 만든다.

export const LADDER_INSTRUCTION = '[힌트 형식] 정답과 최종 결과는 절대 알려주지 말고, "힌트 1:", "힌트 2:", "힌트 3:"으로 시작하는 세 단락으로 점점 구체적인 순서로 힌트를 주세요. 힌트 사이에 다른 설명은 넣지 마세요.';
const SUPPLEMENT_LIMIT = 5000;

// 사용자가 입력한 보충 설명 뒤에 힌트 형식 지시를 붙인다. 서버 한도(5,000자)를 넘지 않게 사용자 입력을 줄인다.
export function ladderSupplement(userText) {
  const base = typeof userText === 'string' ? userText.trim() : '';
  const room = Math.max(0, SUPPLEMENT_LIMIT - LADDER_INSTRUCTION.length - 2);
  return (base ? base.slice(0, room) + '\n\n' : '') + LADDER_INSTRUCTION;
}

const MARK = /(?:^|\n)[ \t>#*_-]*힌트[ \t]*([1-9])(?!\d)[ \t]*[*_]*[ \t]*[:：.)\]-]?[ \t]*[*_]*[ \t]*/g;

const clean = value => value.replace(/^[\s*_:：-]+/, '').replace(/\s*(?:-{3,}|\*{3,})\s*$/, '').trim();

// "힌트 1:", "**힌트 2**" 같은 머리글로 나뉜 답변을 힌트 목록으로 바꾼다. 번호가 1부터 이어지지 않으면 나누지 않는다.
export function parseLadderHints(response) {
  if (typeof response !== 'string' || !response.trim()) return null;
  const marks = [];
  MARK.lastIndex = 0;
  let match;
  while ((match = MARK.exec(response))) marks.push({ n: Number(match[1]), start: match.index, end: MARK.lastIndex });
  if (marks.length < 2 || marks[0].n !== 1) return null;
  for (let i = 1; i < marks.length; i++) if (marks[i].n !== marks[i - 1].n + 1) return null;
  const hints = marks.map((mark, i) => clean(response.slice(mark.end, i + 1 < marks.length ? marks[i + 1].start : response.length)));
  return hints.every(Boolean) ? hints.slice(0, 5) : null;
}

// 글로 입력한 문제의 구조화된 힌트(hint1~hint3)를 목록으로 꺼낸다.
export function structuredHints(solution) {
  if (!solution || typeof solution !== 'object') return [];
  const list = [solution.hint1, solution.hint2, solution.hint3];
  return list.filter(item => typeof item === 'string' && item.trim()).map(item => item.trim());
}

// 한 페이지에 문제가 여러 개일 때 답변이 길어져 오래 걸리므로, 기본은 핵심 풀이만 간결하게 요청한다.
export const BRIEF_INSTRUCTION = '[풀이 방식] 문제가 여러 개면 문제마다 핵심 풀이 과정만 간결하게 보여 주세요. 필요한 식 전개와 계산 위주로 쓰고 서론과 반복 설명은 생략하며, 마지막에 정답을 번호별로 한 줄씩 요약해 주세요. 문제 속 오류나 불확실한 부분은 짧게 알려 주세요.';
export function briefSupplement(userText) {
  const base = typeof userText === 'string' ? userText.trim() : '';
  const room = Math.max(0, SUPPLEMENT_LIMIT - BRIEF_INSTRUCTION.length - 2);
  return (base ? base.slice(0, room) + '\n\n' : '') + BRIEF_INSTRUCTION;
}
