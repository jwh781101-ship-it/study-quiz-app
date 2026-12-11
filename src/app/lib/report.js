// 부모 리포트 계산. 저장된 학습 통계(하루별·단원별)와 오답노트를 읽어
// 최근 7일과 그 전 7일을 비교하고, 약한 단원과 오답이 많은 과목을 골라 준다.
// 화면 없이 테스트할 수 있도록 순수 함수로만 둔다.
import { koreaDay } from './study-daily.js';

const whole = value => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);

export const REPORT_DAYS = 7;
export const DEFAULT_REPORT_EXPIRY_DAYS = 180;

function shiftDay(day, amount) {
  const time = Date.parse(day + 'T00:00:00.000Z');
  if (!Number.isFinite(time)) return day;
  return new Date(time + amount * 86400000).toISOString().slice(0, 10);
}

const sum = (list, key) => list.reduce((total, item) => total + whole(item[key]), 0);

function summarize(list) {
  const questions = sum(list, 'questions');
  const correct = Math.min(sum(list, 'correct'), questions);
  return {
    days: list.length,
    quiz: sum(list, 'quiz'),
    questions,
    correct,
    accuracy: questions > 0 ? Math.round(correct / questions * 100) : 0,
  };
}

export function weeklyReport(stats, wrongNotes, { today = koreaDay(), days = REPORT_DAYS } = {}) {
  const source = stats && typeof stats === 'object' && !Array.isArray(stats) ? stats : {};
  const daily = (Array.isArray(source.daily) ? source.daily : []).filter(item => item && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date));
  const end = today;
  const start = shiftDay(end, -(days - 1));
  const previousEnd = shiftDay(start, -1);
  const previousStart = shiftDay(previousEnd, -(days - 1));
  const between = (from, to) => daily.filter(item => item.date >= from && item.date <= to).sort((a, b) => (a.date < b.date ? 1 : -1));
  const currentList = between(start, end);
  const previousList = between(previousStart, previousEnd);
  const current = summarize(currentList);
  const previous = summarize(previousList);

  const units = (Array.isArray(source.unitStats) ? source.unitStats : [])
    .map(item => ({
      subject: typeof item?.subject === 'string' ? item.subject.slice(0, 30) : '',
      unit: typeof item?.unit === 'string' ? item.unit.slice(0, 40) : '',
      total: whole(item?.total),
    }))
    .filter(item => item.total >= 3)
    .map(item => ({ ...item, correct: Math.min(whole((Array.isArray(source.unitStats) ? source.unitStats : []).find(raw => raw && raw.subject === item.subject && raw.unit === item.unit)?.correct), item.total) }))
    .map(item => ({ ...item, accuracy: Math.round(item.correct / item.total * 100) }));
  const unitKey = item => item.subject + '\u0000' + item.unit;
  const uniqueUnits = [...new Map(units.map(item => [unitKey(item), item])).values()];
  const weakUnits = uniqueUnits.filter(item => item.accuracy < 100).sort((a, b) => a.accuracy - b.accuracy || b.total - a.total).slice(0, 3);

  const wrongSubjects = (Array.isArray(wrongNotes) ? wrongNotes : []).reduce((acc, note) => {
    const subject = typeof note?.subject === 'string' && note.subject.trim() ? note.subject.trim().slice(0, 30) : '기타';
    acc[subject] = (acc[subject] || 0) + 1;
    return acc;
  }, {});
  const topWrongSubjects = Object.entries(wrongSubjects).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([subject, count]) => ({ subject, count }));

  return {
    range: { start, end, previousStart, previousEnd, days },
    current,
    previous,
    delta: {
      questions: current.questions - previous.questions,
      accuracy: current.accuracy - previous.accuracy,
      days: current.days - previous.days,
    },
    weakUnits,
    topWrongSubjects,
    hasData: current.questions > 0 || current.quiz > 0,
    daily: currentList,
  };
}

export function reportLinkStatus(row, now = Date.now()) {
  if (!row) return 'notfound';
  if (row.revoked_at) return 'revoked';
  const expires = Date.parse(row.expires_at || '');
  if (!Number.isFinite(expires) || expires <= now) return 'expired';
  return 'active';
}
