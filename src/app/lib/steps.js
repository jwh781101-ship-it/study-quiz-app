// 사진 풀이의 자연어 답변을 문제별·단계별로 나누는 순수 계산(화면과 분리해 테스트한다).

const HEAD = /^\s*(?:#{1,4}\s*)?(?:\*{1,2})?\s*(\d{1,2})\s*(?:번\s*[:.)]?|[.)])\s*(?:\*{1,2})?\s*(.*)$/;
const FINAL = /^(?:\*{0,2}\s*)?(?:최종\s*)?(?:정답|답)\s*(?:은|:|：|=)|정답은|정답\s*[:：]/;
const FIGURE = /그림\s*해석\s*[:：]/;
const JUNK = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;

const strip = line => line.replace(/\*\*/g, '').replace(/^\s*[-•]\s+/, '').replace(/^#{1,6}\s+/, '').trim();

function toSteps(lines) {
  const out = [];
  for (const raw of lines) {
    if (!raw || !raw.trim() || JUNK.test(raw)) continue;
    // 표나 들여쓴 줄은 앞 단계에 붙인다.
    if ((/^\s{2,}\S/.test(raw) || raw.trim().startsWith('|')) && out.length) { out[out.length - 1].text += '\n' + raw.trim(); continue; }
    const text = strip(raw);
    if (!text) continue;
    out.push({ text, kind: FIGURE.test(text) ? 'figure' : FINAL.test(text) ? 'answer' : 'step' });
  }
  return out.slice(0, 40);
}

// 문제 번호 머리글("7.", "7번", "**7.**")로 나눈다. 앞 번호보다 큰 번호만 새 문제로 보고, 그보다 작거나 같으면 풀이 안의 번호 목록으로 본다.
export function splitSolutions(text) {
  const src = typeof text === 'string' ? text.replace(/\r\n?/g, '\n') : '';
  const lines = src.split('\n');
  const sections = [];
  let current = null;
  let last = 0;
  const lead = [];
  for (const line of lines) {
    const m = line.match(HEAD);
    const n = m ? Number(m[1]) : 0;
    if (m && n > last) {
      current = { label: String(n), lines: m[2] && m[2].trim() ? [m[2]] : [] };
      sections.push(current);
      last = n;
    } else if (current) current.lines.push(line);
    else lead.push(line);
  }
  const result = sections.map(s => ({ label: s.label, steps: toSteps(s.lines) })).filter(s => s.steps.length);
  // 번호 목록이 한 문제의 풀이 단계였던 경우(문제마다 줄이 1개뿐) 하나로 합친다.
  const multiLine = result.filter(s => s.steps.length >= 2).length;
  if (result.length >= 2 && multiLine < result.length / 2) {
    const merged = toSteps(src.split('\n'));
    return merged.length ? [{ label: '풀이', steps: merged }] : [];
  }
  if (!result.length) {
    const all = toSteps(src.split('\n'));
    return all.length ? [{ label: '풀이', steps: all }] : [];
  }
  const leadSteps = toSteps(lead);
  if (leadSteps.length) result[0].steps = [...leadSteps, ...result[0].steps].slice(0, 40);
  return result;
}

// 풀이 글에서 눈여겨볼 곳(식, 숫자와 단위, 보기 번호, 결론 말)을 찾아 나눈다. 화면은 이 조각마다 색만 입히고 HTML은 쓰지 않는다.
const HL = /(?<eq>[A-Za-z0-9(][A-Za-z0-9().^+\-*/×÷ ]*=\s*[A-Za-z0-9(\-−][A-Za-z0-9().^+\-*/×÷]*(?:\s*[+\-−*/×÷=]\s*[A-Za-z0-9(][A-Za-z0-9().^]*)*)|(?<opt>[①②③④⑤])|(?<kw>정답|따라서|그러므로)|(?<num>\d+(?:[.,]\d+)?(?:\s?(?:%|°|℃|cm|mm|km|kg|mg|ml|mL|N|J|W|V|A|Ω|Hz|m|g|L|s|분|초|시간|개|명|원|회|배|도)(?![A-Za-z가-힣]))?)/g;
export function highlightParts(text) {
  const src = typeof text === 'string' ? text : '';
  const out = [];
  let last = 0;
  HL.lastIndex = 0;
  let m;
  while ((m = HL.exec(src))) {
    if (m.index > last) out.push({ t: src.slice(last, m.index), k: '' });
    out.push({ t: m[0], k: m.groups.eq ? 'eq' : m.groups.opt ? 'opt' : m.groups.kw ? 'kw' : 'num' });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ t: src.slice(last), k: '' });
  return out;
}
