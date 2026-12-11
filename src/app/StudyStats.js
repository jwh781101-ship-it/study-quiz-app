'use client';
import { useState, useEffect } from 'react';
import { queueStudyPush } from './lib/study-sync-client';
import { koreaDay } from './lib/study-daily';

const CSS = `
  .study-aux-screen, .study-aux-screen * { box-sizing: border-box; }
  .study-aux-screen { color: #172438; }
  .study-aux-screen button { font-family: inherit; touch-action: manipulation; }
  .study-aux-screen button:focus-visible, .study-aux-screen [role="button"]:focus-visible, .study-aux-screen textarea:focus-visible { outline: 3px solid #3159ac !important; outline-offset: 3px; }
  .study-aux-screen button { min-height: 44px; }
  .study-aux-screen p { overflow-wrap: anywhere; }
  @media (prefers-reduced-motion: reduce) { .study-aux-screen *, .study-aux-screen *::before, .study-aux-screen *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; } }
  @media (max-width: 380px) { .study-aux-screen .aux-metrics { grid-template-columns: 1fr !important; } }
  @keyframes fadeUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
  .fade-up { animation: fadeUp 0.35s ease both; }
  @keyframes barGrow { from{width:0} to{width:var(--w)} }
`;

export default function StudyStats({ onBack }) {
  const [stats, setStats] = useState(null);
  const [wrongItems, setWrongItems] = useState([]);
  const [storageWarning, setStorageWarning] = useState('');
  const [shareNote, setShareNote] = useState('');

  useEffect(() => {
    const empty = { totalQuiz:0, totalCorrect:0, totalQuestions:0, subjectStats:{}, recentDates:[] };
    const warnings = [];
    try {
      const saved = JSON.parse(localStorage.getItem('studyStats') || JSON.stringify(empty));
      const validNumber = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
      if (!saved || typeof saved !== 'object' || Array.isArray(saved) || !['totalQuiz','totalCorrect','totalQuestions'].every(k => validNumber(saved[k])) || !saved.subjectStats || typeof saved.subjectStats !== 'object' || Array.isArray(saved.subjectStats) || !Object.values(saved.subjectStats).every(v => v && typeof v === 'object' && validNumber(v.total) && validNumber(v.correct))) throw new Error('invalid');
      setStats(saved);
    } catch { setStats(empty); warnings.push('학습 통계를 불러오지 못했어요.'); }
    try {
      const wrong = JSON.parse(localStorage.getItem('wrongNote') || '[]');
      if (!Array.isArray(wrong) || !wrong.every(item => item && typeof item === 'object' && typeof item.subject === 'string')) throw new Error('invalid');
      setWrongItems(wrong);
    } catch { warnings.push('오답 보관함을 불러오지 못했어요.'); }
    if (warnings.length) setStorageWarning(warnings.join(' ') + ' 기존 데이터는 삭제하지 않았습니다.');
  }, []);

  if (!stats) return null;

  const accuracy = stats.totalQuestions > 0 ? Math.round(stats.totalCorrect / stats.totalQuestions * 100) : 0;
  const wrongBySubject = wrongItems.reduce((acc, item) => {
    acc[item.subject] = (acc[item.subject] || 0) + 1;
    return acc;
  }, {});

  const subjectEntries = Object.entries(stats.subjectStats || {}).sort((a, b) => b[1].total - a[1].total);
  const maxTotal = subjectEntries.length > 0 ? Math.max(1, ...subjectEntries.map(([,v]) => v.total)) : 1;

  // 오늘의 학습 카드(v0): 학부모에게 문자·카톡으로 그대로 보낼 수 있는 짧은 요약.
  const daily = Array.isArray(stats.daily) ? stats.daily : [];
  const today = koreaDay();
  const todayEntry = daily.find(item => item && item.date === today) || null;
  const weekDays = daily.filter(item => item && typeof item.date === 'string' && item.date >= koreaDay(Date.now() - 6 * 86400000));
  const weekQuestions = weekDays.reduce((sum, item) => sum + (Number(item.questions) || 0), 0);
  const weekCorrect = weekDays.reduce((sum, item) => sum + (Number(item.correct) || 0), 0);
  const units = Array.isArray(stats.unitStats) ? stats.unitStats : [];
  const weakUnits = units.filter(item => item && item.total >= 3 && item.correct < item.total)
    .map(item => ({ ...item, accuracy: Math.round(item.correct / item.total * 100) }))
    .sort((a, b) => a.accuracy - b.accuracy).slice(0, 3);
  const shareText = () => {
    const dateLabel = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date());
    const lines = ['📚 오늘의 학습 (' + dateLabel + ')'];
    if (todayEntry) lines.push('• 문제 ' + todayEntry.questions + '개 · 정답 ' + todayEntry.correct + '개' + (todayEntry.questions > 0 ? ' (' + Math.round(todayEntry.correct / todayEntry.questions * 100) + '%)' : ''));
    else lines.push('• 오늘은 아직 학습 기록이 없어요.');
    lines.push('• 이번 주 ' + weekDays.length + '일 공부 · 문제 ' + weekQuestions + '개 · 정답률 ' + (weekQuestions > 0 ? Math.round(weekCorrect / weekQuestions * 100) : 0) + '%');
    if (weakUnits.length) lines.push('• 더 볼 단원: ' + weakUnits.map(item => (item.unit || item.subject) + ' ' + item.accuracy + '%').join(', '));
    lines.push('AI시험도우미');
    return lines.join('\n');
  };
  const shareToday = async () => {
    const text = shareText();
    setShareNote('');
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: '오늘의 학습 카드', text });
        setShareNote('학습 카드를 공유했어요.');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setShareNote('학습 카드를 복사했어요. 문자·카톡에 붙여넣어 보내세요.');
        return;
      }
      setShareNote(text);
    } catch (error) {
      if (error?.name === 'AbortError') return;
      setShareNote('공유하지 못했어요. 아래 내용을 길게 눌러 복사해 주세요.\n' + text);
    }
  };

  return (
    <div className="study-aux-screen" style={{ minHeight:'100vh', background:'#f4f6f9', fontFamily:"'Noto Sans KR','Apple SD Gothic Neo',sans-serif", paddingBottom:40 }}>
      <style>{CSS}</style>

      {/* 헤더 */}
      <div style={{ background:'#fff', borderBottom:'1px solid #f0f0f5', padding:'16px 20px', position:'sticky', top:0, zIndex:100 }}>
        <div style={{ maxWidth:640, margin:'0 auto', display:'flex', alignItems:'center', gap:12 }}>
          <button aria-label="이전 화면으로 돌아가기" onClick={onBack} style={{ width:36, height:36, borderRadius:10, border:'1px solid #dce3ec', background:'#fff', cursor:'pointer', fontSize:18, flexShrink:0 }}>←</button>
          <div style={{ width:38, height:38, borderRadius:12, background:'linear-gradient(135deg,#334e7d,#526d98)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:20 }}>📊</div>
          <div>
            <h1 style={{ margin:0, fontSize:17, fontWeight:800, color:'#172438' }}>학습 통계</h1>
            <p style={{ margin:0, fontSize:11, color:'#66748a' }}>나의 공부 현황</p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth:640, margin:'0 auto', padding:'16px' }}>

        {storageWarning && <p role="alert" style={{ color:'#b45309', fontSize:13 }}>{storageWarning}</p>}
        {stats.totalQuiz === 0 ? (
          <div style={{ textAlign:'center', padding:'80px 24px' }} className="fade-up">
            <div style={{ fontSize:52, marginBottom:16 }}>📊</div>
            <p style={{ fontSize:18, fontWeight:900, color:'#172438', margin:'0 0 8px' }}>아직 데이터가 없어요!</p>
            <p style={{ fontSize:13, color:'#66748a' }}>시험문제를 풀고 채점하면 통계가 쌓여요</p>
          </div>
        ) : (
          <div className="fade-up">

            {/* 오늘의 학습 카드 공유(v0) */}
            <div style={{ background:'#fff', borderRadius:20, border:'1px solid #dce3ec', padding:18, marginBottom:14 }}>
              <p style={{ margin:'0 0 4px', fontSize:14, fontWeight:800, color:'#172438' }}>📮 오늘의 학습 카드</p>
              <p style={{ margin:'0 0 12px', fontSize:12, color:'#66748a' }}>학부모님께 문자·카톡으로 보낼 수 있는 요약이에요. 공부한 날에만 보여요.</p>
              {todayEntry ? <p style={{ margin:'0 0 12px', fontSize:13, color:'#334155', lineHeight:1.7, whiteSpace:'pre-line' }}>{shareText()}</p>
                : <p style={{ margin:'0 0 12px', fontSize:13, color:'#66748a' }}>오늘 학습 기록이 아직 없어요. 문제를 풀고 채점하면 카드가 만들어져요.</p>}
              <button className="primary" style={{ width:'100%' }} onClick={shareToday} disabled={!todayEntry}>오늘의 학습 카드 공유</button>
              {shareNote && <p role="status" style={{ margin:'10px 0 0', fontSize:12, color:'#334155', whiteSpace:'pre-line', overflowWrap:'anywhere' }}>{shareNote}</p>}
            </div>

            {/* 핵심 지표 */}
            <div className="aux-metrics" style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10, marginBottom:14 }}>
              {[
                { label:'총 시험 횟수', value:`${stats.totalQuiz}회`, emoji:'📝', color:'#6366f1', bg:'#eef2ff' },
                { label:'총 문제 수', value:`${stats.totalQuestions}문제`, emoji:'❓', color:'#3b82f6', bg:'#eff6ff' },
                { label:'전체 정답률', value:`${accuracy}%`, emoji:'🎯', color: accuracy >= 80?'#10b981':accuracy >= 60?'#f59e0b':'#ef4444', bg: accuracy >= 80?'#ecfdf5':accuracy >= 60?'#fffbeb':'#fef2f2' },
              ].map((item, i) => (
                <div key={i} style={{ background:'#fff', borderRadius:16, padding:'14px 10px', textAlign:'center', border:`1.5px solid ${item.bg}`, boxShadow:'0 2px 8px rgba(0,0,0,0.04)' }}>
                  <div style={{ fontSize:24, marginBottom:6 }}>{item.emoji}</div>
                  <p style={{ margin:'0 0 4px', fontSize:18, fontWeight:900, color:item.color }}>{item.value}</p>
                  <p style={{ margin:0, fontSize:12, color:'#526174', fontWeight:600 }}>{item.label}</p>
                </div>
              ))}
            </div>

            {/* 정답률 게이지 */}
            <div style={{ background:'#fff', borderRadius:20, border:'1px solid #dce3ec', padding:20, marginBottom:14 }}>
              <p style={{ margin:'0 0 12px', fontSize:14, fontWeight:800, color:'#172438' }}>🎯 전체 정답률</p>
              <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                <div style={{ flex:1, height:14, background:'#f1f2f6', borderRadius:10, overflow:'hidden' }}>
                  <div style={{ height:'100%', width:`${accuracy}%`, background: accuracy >= 80?'linear-gradient(135deg,#17665f,#245b65)':accuracy >= 60?'linear-gradient(135deg,#f59e0b,#d97706)':'linear-gradient(135deg,#ef4444,#dc2626)', borderRadius:10, transition:'width 1s ease' }} />
                </div>
                <span style={{ fontSize:18, fontWeight:900, color:'#172438', minWidth:45 }}>{accuracy}%</span>
              </div>
              <div style={{ display:'flex', justifyContent:'space-between', marginTop:8, fontSize:11, color:'#68758a' }}>
                <span>맞은 문제: {stats.totalCorrect}개</span>
                <span>틀린 문제: {stats.totalQuestions - stats.totalCorrect}개</span>
              </div>
            </div>

            {/* 과목별 통계 */}
            {subjectEntries.length > 0 && (
              <div style={{ background:'#fff', borderRadius:20, border:'1px solid #dce3ec', padding:20, marginBottom:14 }}>
                <p style={{ margin:'0 0 16px', fontSize:14, fontWeight:800, color:'#172438' }}>📚 과목별 문제 수</p>
                {subjectEntries.map(([subject, data]) => {
                  const subjectAccuracy = data.total > 0 ? Math.round(data.correct / data.total * 100) : 0;
                  const barWidth = Math.round(data.total / maxTotal * 100);
                  return (
                    <div key={subject} style={{ marginBottom:14 }}>
                      <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
                        <span style={{ fontSize:13, fontWeight:700, color:'#172438' }}>{subject}</span>
                        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                          <span style={{ fontSize:12, color:'#66748a' }}>{data.total}문제 · 정답 {data.correct}개</span>
                          <span style={{ fontSize:12, fontWeight:800, color: subjectAccuracy >= 80?'#10b981':subjectAccuracy >= 60?'#f59e0b':'#ef4444' }}>{subjectAccuracy}%</span>
                        </div>
                      </div>
                      <div style={{ height:10, background:'#f1f2f6', borderRadius:6, overflow:'hidden' }}>
                        <div style={{ height:'100%', width:`${barWidth}%`, background:'linear-gradient(135deg,#334e7d,#526d98)', borderRadius:6, transition:'width 1s ease' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 약한 단원 */}
            {weakUnits.length > 0 && (
              <div style={{ background:'#fff', borderRadius:20, border:'1px solid #dce3ec', padding:20, marginBottom:14 }}>
                <p style={{ margin:'0 0 4px', fontSize:14, fontWeight:800, color:'#172438' }}>🧭 더 볼 단원</p>
                <p style={{ margin:'0 0 12px', fontSize:12, color:'#66748a' }}>정답률이 낮은 단원부터 다시 보면 좋아요.</p>
                {weakUnits.map(item => (
                  <div key={(item.subject || '') + '|' + (item.unit || '')} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 14px', borderRadius:12, background:'#f8fafc', marginBottom:8, border:'1px solid #e3e8f4' }}>
                    <span style={{ fontSize:13, fontWeight:700, color:'#172438' }}>{item.unit || item.subject}</span>
                    <span style={{ fontSize:12, fontWeight:800, color: item.accuracy >= 60 ? '#d97706' : '#ef4444' }}>{item.accuracy}% · {item.total}문제</span>
                  </div>
                ))}
              </div>
            )}

            {/* 보관 중인 오답 */}
            {Object.keys(wrongBySubject).length > 0 && (
              <div style={{ background:'#fff', borderRadius:20, border:'1.5px solid #fde68a', padding:20, marginBottom:14 }}>
                <p style={{ margin:'0 0 4px', fontSize:14, fontWeight:800, color:'#172438' }}>⚠️ 보관 중인 오답</p>
                <p style={{ margin:'0 0 14px', fontSize:12, color:'#66748a' }}>집중적으로 복습해보세요!</p>
                {Object.entries(wrongBySubject).sort((a,b) => b[1]-a[1]).map(([subject, count]) => (
                  <div key={subject} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 14px', borderRadius:12, background:'#fffbeb', marginBottom:8, border:'1px solid #fde68a' }}>
                    <span style={{ fontSize:14, fontWeight:700, color:'#172438' }}>{subject}</span>
                    <span style={{ fontSize:13, fontWeight:900, color:'#d97706' }}>오답 {count}개</span>
                  </div>
                ))}
              </div>
            )}

            {/* 초기화 */}
            <button onClick={()=>{
              if (confirm('학습 통계를 초기화할까요?')) {
                try { localStorage.removeItem('studyStats'); setStats({ totalQuiz:0, totalCorrect:0, totalQuestions:0, subjectStats:{}, recentDates:[] }); setStorageWarning(''); queueStudyPush(); }
                catch { setStorageWarning('학습 통계를 초기화하지 못했어요. 다시 시도해주세요.'); }
              }
            }} style={{ width:'100%', padding:14, borderRadius:16, border:'1px solid #dce3ec', background:'#fff', color:'#68758a', fontSize:13, cursor:'pointer', fontFamily:'inherit' }}>
              통계 초기화
            </button>

          </div>
        )}
      </div>
    </div>
  );
}
