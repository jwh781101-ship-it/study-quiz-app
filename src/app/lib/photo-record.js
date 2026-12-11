// 사진 답안 채점 결과를 오답노트·학습 통계에 넣을 수 있는지 계산하는 순수 함수.
// 오답노트 항목 모양은 문제 세트 채점(page.js persist)이 저장하는 것과 같게 맞춘다.
// 사진 채점은 문제 본문을 돌려주지 않으므로 '3번 문제'처럼 번호로 문제를 가리킨다.

const NOTE_STATUSES = ['incorrect', 'unanswered'];

import { addDailyEntry, koreaDay } from './study-daily.js';

const text = value => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');

function questionLabel(item, index) {
  const number = text(item && item.number);
  return (number || String(index + 1) + '번째') + ' 문제 · 사진 답안';
}

// 채점한 문항 중 오답·미작성만 오답노트 항목으로 만든다. '확인 필요(unclear)'는 오답이 아니므로 넣지 않는다.
export function photoWrongNotes(result, meta = {}) {
  const items = result && Array.isArray(result.results) ? result.results : [];
  const subject = text(meta.subject) || '기타';
  const grade = text(meta.grade);
  const date = text(meta.date);
  const base = Number.isFinite(meta.now) ? meta.now : Date.now();
  const notes = [];
  items.forEach((item, index) => {
    if (!item || typeof item !== 'object' || !NOTE_STATUSES.includes(item.status)) return;
    notes.push({
      id: base + index,
      date,
      subject,
      grade,
      question: questionLabel(item, index),
      options: null,
      answer: text(item.correctAnswer),
      myAnswer: text(item.studentAnswer),
      explanation: text(item.explanation),
    });
  });
  return notes;
}

export function photoCounts(result) {
  const items = result && Array.isArray(result.results) ? result.results : [];
  const counts = { total: 0, correct: 0 };
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    if (item.status === 'correct') { counts.total += 1; counts.correct += 1; }
    else if (item.status === 'incorrect' || item.status === 'unanswered') counts.total += 1;
  }
  return counts;
}

const num = value => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);

// 문제 세트 채점과 같은 통계 규칙으로 한 번 더한다(총 시험 1회, 문항 수·정답 수, 과목별 기록, 학습 날짜).
// 부모 리포트가 주차별 학습량을 셀 수 있도록 한국 날짜(day) 기준 하루 칸도 함께 더한다.
// 사진 채점은 단원을 알 수 없어 단원별 기록에는 넣지 않는다.
export function applyPhotoStats(stats, { subject = '기타', counts, date = '', day = koreaDay() } = {}) {
  if (!counts || !(counts.total > 0)) return null;
  const source = stats && typeof stats === 'object' && !Array.isArray(stats) ? stats : {};
  const subjectStats = source.subjectStats && typeof source.subjectStats === 'object' && !Array.isArray(source.subjectStats) ? source.subjectStats : {};
  const previous = subjectStats[subject] && typeof subjectStats[subject] === 'object' ? subjectStats[subject] : {};
  const dates = Array.isArray(source.recentDates) ? source.recentDates.filter(item => typeof item === 'string') : [];
  return {
    totalQuiz: num(source.totalQuiz) + 1,
    totalCorrect: num(source.totalCorrect) + counts.correct,
    totalQuestions: num(source.totalQuestions) + counts.total,
    subjectStats: {
      ...subjectStats,
      [subject]: { total: num(previous.total) + counts.total, correct: num(previous.correct) + counts.correct },
    },
    recentDates: [date, ...dates.filter(item => item !== date)].filter(Boolean).slice(0, 30),
    daily: addDailyEntry(source.daily, { date: day, quiz: 1, questions: counts.total, correct: counts.correct }),
    unitStats: Array.isArray(source.unitStats) ? source.unitStats : [],
  };
}
