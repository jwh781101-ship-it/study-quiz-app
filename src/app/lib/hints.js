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

// 흐려서 읽을 수 없는 문제는 풀이를 지어내지 말고 마지막 줄에 번호만 표시하게 해, 앱이 그 문제만 확대해서 다시 풀 수 있게 한다.
export const UNREADABLE_INSTRUCTION = '[판독 표시 규칙] ① 글자·숫자·기호가 지워졌거나 너무 흐려서 문제 자체를 알 수 없을 때만 풀지 말고 "번호. 읽을 수 없음"이라고 쓰세요. ② 그림·도형·회로·그래프가 있는 문제는 포기하지 말고, 문제 글과 그림에서 보이는 정보(이름표, 방향, 극, 수치, 화살표)를 모두 이용해 끝까지 푸세요. 정답 판단에 쓴 그림 해석은 해당 문제 풀이 안에 "(그림 해석: …)" 한 줄로 적으세요. ③ 사진에 손으로 쓴 동그라미·체크·풀이 흔적이 있어도 그것을 정답으로 믿지 말고 문제를 새로 풀어 주세요. ④ 읽은 내용이나 그림 해석이 조금이라도 의심스러운 문제가 있으면 답변 맨 마지막 줄에 해당 번호를 모아 "[불확실: 6, 8]" 형식으로 적고, 완전히 못 읽은 문제는 "[확인불가: 3, 7]" 형식으로 적으세요. 해당하는 문제가 없으면 그 줄은 쓰지 마세요. 본문에는 "잘못 읽었을 수 있다" 같은 말을 따로 쓰지 말고 이 표시만 사용하세요.';
export function solveSupplement(userText, { brief = false } = {}) {
  const base = typeof userText === 'string' ? userText.trim() : '';
  const instruction = (brief ? BRIEF_INSTRUCTION + ' ' : '') + UNREADABLE_INSTRUCTION;
  const room = Math.max(0, SUPPLEMENT_LIMIT - instruction.length - 2);
  return (base ? base.slice(0, room) + '\n\n' : '') + instruction;
}

const UNREADABLE = /\[\s*(?:확인\s*불가|불확실)\s*[:：]\s*([^\]\n]{1,80})\]/g;
// 답변 끝의 "[확인불가: 3, 7]"(못 읽음)·"[불확실: 6]"(읽었지만 의심) 표시를 읽어 번호 목록을 만들고, 화면에 보일 글에서는 그 줄을 뺀다.
export function parseUnreadable(response) {
  if (typeof response !== 'string') return { numbers: [], text: '' };
  const numbers = [];
  UNREADABLE.lastIndex = 0;
  let match;
  while ((match = UNREADABLE.exec(response))) {
    for (const raw of match[1].split(/[,，、/\s]+/)) {
      const label = raw.replace(/번$/, '').replace(/^[#.]+|[.]+$/g, '').trim();
      if (!label || /^(없음|없다|none|-)$/i.test(label)) continue;
      // 문제 번호처럼 보이는 것만 받는다: 3, 12, 3-1, 3(1), (2), 가, A
      if (!/^(?:[0-9]{1,3}(?:[-.][0-9]{1,2})?(?:\([0-9가-힣]\))?|\([0-9가-힣]\)|[가-힣A-Za-z])$/.test(label)) continue;
      if (!numbers.includes(label)) numbers.push(label);
    }
  }
  const text = response.replace(UNREADABLE, '').replace(/\n{3,}/g, '\n\n').trimEnd();
  return { numbers: numbers.slice(0, 8), text };
}

// 확대본으로 다시 풀 때의 요청 문장. 확대본은 같은 시험지를 나눈 구역이며 일부가 겹친다고 알려 준다.
export function zoomSupplement(userText, numbers, { grid = '4', brief = true } = {}) {
  const base = typeof userText === 'string' ? userText.trim() : '';
  const list = (Array.isArray(numbers) ? numbers : []).slice(0, 8).join(', ');
  const instruction = '[확대 재시도] 첨부된 이미지들은 같은 시험지를 ' + grid + ' 구역으로 나누어 확대한 것입니다(구역끼리 일부 겹칩니다). 다음 문제만 찾아서 풀어 주세요: ' + list + '번. 번호 순서대로 답하세요. 글자나 숫자를 이번에도 읽을 수 없는 문제는 풀이를 지어내지 말고 "읽을 수 없음"이라고만 적고, 그림이 있는 문제는 그림 해석을 "(그림 해석: …)" 한 줄로 적은 뒤 끝까지 풀어 주세요. 사진에 손으로 쓴 표시는 정답으로 믿지 마세요.' + (brief ? ' ' + BRIEF_INSTRUCTION : '');
  const room = Math.max(0, SUPPLEMENT_LIMIT - instruction.length - 2);
  return (base ? base.slice(0, room) + '\n\n' : '') + instruction;
}

// 사용자가 사진에서 고른 문제 영역만 잘라 확대해 보낼 때의 요청 문장. 확대본이므로 다시 구역 확대를 하지 않는다.
export const CROP_INSTRUCTION = '[영역 확대] 첨부된 이미지는 시험지에서 풀어야 할 문제 부분만 잘라 크게 만든 것입니다. 이미지에 온전히 보이는 문제를 모두 풀어 주세요. 가장자리에 일부만 걸린 이웃 문제는 풀지 마세요.';
export const MULTI_CROP_INSTRUCTION = '[여러 영역] 이 이미지는 고른 문제 영역 여러 개를 위에서 아래로 이어 붙인 것입니다. 영역 사이에는 흰 띠와 회색 가로선이 있습니다. 영역마다 온전히 보이는 문제를 빠짐없이 모두 풀어 주세요.';
export function cropSupplement(userText, { brief = true, multi = false } = {}) {
  const base = typeof userText === 'string' ? userText.trim() : '';
  const instruction = CROP_INSTRUCTION + ' ' + (multi ? MULTI_CROP_INSTRUCTION + ' ' : '') + (brief ? BRIEF_INSTRUCTION + ' ' : '') + UNREADABLE_INSTRUCTION;
  const room = Math.max(0, SUPPLEMENT_LIMIT - instruction.length - 2);
  return (base ? base.slice(0, room) + '\n\n' : '') + instruction;
}
