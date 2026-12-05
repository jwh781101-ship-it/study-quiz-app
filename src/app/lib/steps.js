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
