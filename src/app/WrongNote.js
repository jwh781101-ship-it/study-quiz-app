'use client';
import { useState, useEffect, useRef } from 'react';
import { queueStudyPush } from './lib/study-sync-client';
import { dateKey, daysBetween, dueLabel, pickSession, scheduleReview, summarize, SESSION_SIZE } from './lib/review';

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
`;


// 오늘 복습할 오답을 한 문제씩 풀어 보고, 맞힘 여부에 따라 다음 복습 일정을 정한다.
function ReviewSession({ ids, byId, items, onGrade, onClose }) {
  const [queue, setQueue] = useState(() => ids.map(id => ({ id, retry: false })));
  const [pos, setPos] = useState(0);
  const [picked, setPicked] = useState(null);
  const [typed, setTyped] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [firstTry, setFirstTry] = useState({});
  const entry = queue[pos];
  const item = entry ? byId[entry.id] : null;
  const done = pos >= queue.length || !item;
  const hasOptions = !!(item && Array.isArray(item.options) && item.options.length);

  const grade = correct => {
    if (!entry || !item) return;
    if (!entry.retry) {
      setFirstTry(prev => ({ ...prev, [entry.id]: correct }));
      onGrade(entry.id, correct);
      // 틀린 문제는 이번 복습 끝에 한 번 더 보여 준다(일정에는 반영하지 않는다).
      if (!correct) setQueue(prev => [...prev, { id: entry.id, retry: true }]);
    }
  };
  const choose = option => {
    if (revealed) return;
    setPicked(option);
    setRevealed(true);
    grade(option === item.answer);
  };
  const next = () => { setPos(pos + 1); setPicked(null); setTyped(''); setRevealed(false); };
  const answer = correct => { grade(correct); next(); };

  if (done) {
    const results = ids.map(id => firstTry[id]).filter(value => value !== undefined);
    const right = results.filter(Boolean).length;
    const info = summarize(items, dateKey());
    const nextLabel = info.due > 0 ? '아직 복습할 오답이 ' + info.due + '개 남아 있어요.' : info.nextDue ? (daysBetween(dateKey(), info.nextDue) <= 1 ? '다음 복습은 내일 나와요.' : '다음 복습은 ' + daysBetween(dateKey(), info.nextDue) + '일 뒤에 나와요.') : '';
    return (
      <div className="rv-wrap fade-up" role="status">
        <div className="rv-card rv-done">
          <h2>오늘 복습을 마쳤어요</h2>
          <p className="rv-big">{results.length}문제 중 {right}문제 정답</p>
          <p className="rv-sub">{right === results.length ? '모두 맞혔어요. 꾸준히 복습하면 더 오래 기억돼요.' : '틀린 문제는 내일 다시 나와요. 해설을 한 번 더 읽어 보세요.'}</p>
          {nextLabel && <p className="rv-sub">{nextLabel}</p>}
          <div className="rv-actions">
            {info.due > 0 && <button className="primary" onClick={() => onClose(true)}>이어서 복습</button>}
            <button className="secondary" onClick={() => onClose(false)}>오답보관함으로</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rv-wrap fade-up">
      <div className="rv-progress" role="progressbar" aria-label="복습 진행" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={pos}><div style={{ width: (pos / queue.length * 100) + '%' }} /></div>
      <p className="rv-meta">{pos + 1} / {queue.length}{entry.retry ? ' · 틀린 문제 다시 풀기' : ''} · {item.subject}</p>
      <div className="rv-card">
        <p className="rv-q">{item.question}</p>
        {hasOptions ? (
          <div className="rv-opts">
            {item.options.map((option, i) => {
              const isAnswer = option === item.answer;
              const state = !revealed ? '' : isAnswer ? ' ok' : option === picked ? ' no' : '';
              return <button key={i} className={'rv-opt' + state} disabled={revealed} onClick={() => choose(option)}>{option}{revealed && isAnswer ? ' ✓' : ''}</button>;
            })}
          </div>
        ) : !revealed ? (
          <div className="rv-write">
            <label htmlFor="rv-typed" className="rv-sub">내 답을 먼저 떠올려 보세요 (적지 않아도 돼요)</label>
            <textarea id="rv-typed" value={typed} onChange={e => setTyped(e.target.value)} placeholder="여기에 써 보기" />
            <button className="primary full" onClick={() => setRevealed(true)}>정답 확인</button>
          </div>
        ) : null}
        {revealed && (
          <div className="rv-result" role="status">
            {hasOptions ? <p className={picked === item.answer ? 'rv-good' : 'rv-bad'}>{picked === item.answer ? '정답이에요' : '아쉬워요. 초록색으로 표시된 보기가 정답이에요'}</p> : <><p className="rv-label">정답</p><p className="rv-ans">{item.answer}</p>{typed.trim() && <p className="rv-sub">내가 쓴 답: {typed}</p>}</>}
            {item.explanation && <div className="rv-expl"><p className="rv-label">해설</p><p>{item.explanation}</p></div>}
            {hasOptions ? <button className="primary full" onClick={next}>{pos + 1 >= queue.length ? '결과 보기' : '다음 문제'}</button> : <div className="rv-actions"><button className="secondary" onClick={() => answer(false)}>헷갈렸어요</button><button className="primary" onClick={() => answer(true)}>맞혔어요</button></div>}
          </div>
        )}
      </div>
    </div>
  );
}

export default function WrongNote({ onBack }) {
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [filterSubject, setFilterSubject] = useState('전체');
  const [storageWarning, setStorageWarning] = useState('');
  const [reviewing, setReviewing] = useState(null);
  const itemsRef = useRef([]);
  useEffect(() => { itemsRef.current = items; }, [items]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('wrongNote') || '[]');
      if (!Array.isArray(saved) || !saved.every(item => item && typeof item === 'object' && !Array.isArray(item) && (typeof item.id === 'string' || typeof item.id === 'number') && ['subject','grade','date','question','answer','myAnswer','explanation'].every(k => item[k] == null || typeof item[k] === 'string' || typeof item[k] === 'number') && (item.options == null || (Array.isArray(item.options) && item.options.every(o => typeof o === 'string' || typeof o === 'number'))))) throw new Error('invalid');
      setItems(saved);
    } catch { setStorageWarning('오답 데이터를 불러오지 못했어요. 기존 데이터는 삭제하지 않았습니다.'); }
  }, []);

  const today = dateKey();
  const info = summarize(items, today);
  const byId = Object.fromEntries(items.map(item => [item.id, item]));
  const startReview = () => setReviewing(pickSession(items, dateKey(), SESSION_SIZE).map(item => item.id));
  // 복습 결과는 바로 저장해 도중에 나가도 일정이 남는다.
  const applyReview = (id, correct) => {
    const updated = itemsRef.current.map(item => (item.id === id ? { ...item, ...scheduleReview(item, correct, dateKey()) } : item));
    try { localStorage.setItem('wrongNote', JSON.stringify(updated)); itemsRef.current = updated; setItems(updated); setStorageWarning(''); queueStudyPush(); }
    catch { setStorageWarning('복습 결과를 저장하지 못했어요. 기기 저장 공간을 확인해 주세요.'); }
  };
  const closeReview = again => { setReviewing(null); if (again) { const next = pickSession(itemsRef.current, dateKey(), SESSION_SIZE).map(item => item.id); if (next.length) setTimeout(() => setReviewing(next), 0); } };

  const subjects = ['전체', ...new Set(items.map(i => i.subject))];

  const filtered = filterSubject === '전체' ? items : items.filter(i => i.subject === filterSubject);

  const deleteItem = (id) => {
    const updated = items.filter(i => i.id !== id);
    try { localStorage.setItem('wrongNote', JSON.stringify(updated)); setItems(updated); setSelected(null); setStorageWarning(''); queueStudyPush(); }
    catch { setStorageWarning('오답 삭제 내용을 저장하지 못했어요. 다시 시도해주세요.'); }
  };

  const clearAll = () => {
    if (confirm('오답보관함을 전체 삭제할까요?')) {
      try { localStorage.removeItem('wrongNote'); setItems([]); setSelected(null); setStorageWarning(''); queueStudyPush(); }
      catch { setStorageWarning('오답을 삭제하지 못했어요. 다시 시도해주세요.'); }
    }
  };

  return (
    <div className="study-aux-screen" style={{ minHeight:'100vh', background:'#f4f6f9', fontFamily:"'Noto Sans KR','Apple SD Gothic Neo',sans-serif", paddingBottom:40 }}>
      <style>{CSS}</style>

      {/* 헤더 */}
      <div style={{ background:'#fff', borderBottom:'1px solid #f0f0f5', padding:'16px 20px', position:'sticky', top:0, zIndex:100 }}>
        <div style={{ maxWidth:640, margin:'0 auto', display:'flex', alignItems:'center', gap:12 }}>
          <button aria-label="이전 화면으로 돌아가기" onClick={reviewing ? () => setReviewing(null) : onBack} style={{ width:36, height:36, borderRadius:10, border:'1px solid #dce3ec', background:'#fff', cursor:'pointer', fontSize:18, flexShrink:0 }}>←</button>
          <div style={{ width:38, height:38, borderRadius:12, background:'linear-gradient(135deg,#8d6846,#ad8060)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:20 }}>📝</div>
          <div style={{ flex:1 }}>
            <h1 style={{ margin:0, fontSize:17, fontWeight:800, color:'#172438' }}>오답보관함</h1>
            <p style={{ margin:0, fontSize:11, color:'#66748a' }}>틀린 문제 {items.length}개 저장됨</p>
          </div>
          {items.length > 0 && (
            <button onClick={clearAll} style={{ background:'none', border:'none', color:'#ef4444', fontSize:12, cursor:'pointer', fontWeight:700 }}>전체삭제</button>
          )}
        </div>
      </div>

      <div style={{ maxWidth:640, margin:'0 auto', padding:'16px' }}>

        {storageWarning && <p role="alert" style={{ color:'#b45309', fontSize:13 }}>{storageWarning}</p>}
        {reviewing ? (
          <ReviewSession key={reviewing.join(',')} ids={reviewing} byId={byId} items={items} onGrade={applyReview} onClose={closeReview} />
        ) : items.length === 0 ? (
          <div style={{ textAlign:'center', padding:'80px 24px' }} className="fade-up">
            <div style={{ fontSize:52, marginBottom:16 }}>📭</div>
            <p style={{ fontSize:18, fontWeight:900, color:'#172438', margin:'0 0 8px' }}>오답이 없어요!</p>
            <p style={{ fontSize:13, color:'#66748a' }}>시험문제를 풀고 채점하면 틀린 문제가 여기에 저장돼요</p>
          </div>
        ) : (
          <>
            <section className="rv-banner" aria-label="오늘의 오답 복습">
              <div>
                <b>{info.due > 0 ? '오늘 복습할 오답 ' + info.due + '개' : '오늘 복습을 모두 마쳤어요'}</b>
                <span>{info.due > 0 ? '한 번에 ' + Math.min(info.due, SESSION_SIZE) + '개씩 · 마스터한 오답 ' + info.mastered + '개' : info.nextDue ? (daysBetween(today, info.nextDue) <= 1 ? '다음 복습은 내일 나와요' : '다음 복습은 ' + daysBetween(today, info.nextDue) + '일 뒤에 나와요') : '마스터한 오답 ' + info.mastered + '개'}</span>
              </div>
              {info.due > 0 && <button className="primary" onClick={startReview}>복습 시작</button>}
            </section>
            {/* 과목 필터 */}
            <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:14 }}>
              {subjects.map(s => (
                <button key={s} aria-pressed={filterSubject===s} onClick={()=>setFilterSubject(s)}
                  style={{ padding:'6px 14px', borderRadius:20, border:`1.5px solid ${filterSubject===s?'#f59e0b':'#e8e9ef'}`, background: filterSubject===s?'#fffbeb':'#fff', color: filterSubject===s?'#d97706':'#555', fontSize:13, fontWeight: filterSubject===s?700:500, cursor:'pointer', fontFamily:'inherit' }}>
                  {s}
                </button>
              ))}
            </div>

            {/* 오답 목록 */}
            {filtered.map((item, idx) => (
              <div key={item.id} className="fade-up" style={{ background:'#fff', borderRadius:20, border:'1.5px solid #fde68a', padding:16, marginBottom:10, cursor:'pointer' }}
                role="button" tabIndex={0} aria-expanded={selected?.id === item.id} onKeyDown={e=>{ if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSelected(selected?.id === item.id ? null : item); } }} onClick={()=>setSelected(selected?.id === item.id ? null : item)}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:8 }}>
                  <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                    <span style={{ background:'#fef3c7', color:'#d97706', borderRadius:8, padding:'3px 10px', fontSize:11, fontWeight:800 }}>{item.subject}</span>
                    <span style={{ background:'#f1f2f6', color:'#666', borderRadius:8, padding:'3px 10px', fontSize:11 }}>{item.grade}</span>
                    <span style={{ background:'#f1f2f6', color:'#666', borderRadius:8, padding:'3px 10px', fontSize:11 }}>{item.date}</span>
                    <span style={{ background:'#eef2ff', color:'#3449b2', borderRadius:8, padding:'3px 10px', fontSize:11, fontWeight:700 }}>{dueLabel(item, today)}</span>
                  </div>
                  <button aria-label={`${item.subject || ''} 문제 삭제`} onClick={e=>{ e.stopPropagation(); deleteItem(item.id); }}
                    style={{ background:'none', border:'none', color:'#68758a', fontSize:16, cursor:'pointer', padding:'0 4px' }}>×</button>
                </div>
                <p style={{ margin:'0 0 8px', fontSize:14, fontWeight:700, color:'#172438', lineHeight:1.6 }}>{item.question}</p>

                {selected?.id === item.id && (
                  <div style={{ marginTop:12 }}>
                    {/* 선택지 */}
                    {item.options && (
                      <div style={{ display:'flex', flexDirection:'column', gap:6, marginBottom:12 }}>
                        {item.options.map((opt, oi) => {
                          const isAnswer = opt === item.answer;
                          const isMyWrong = opt === item.myAnswer && !isAnswer;
                          return (
                            <div key={oi} style={{ padding:'10px 14px', borderRadius:12, border:`1.5px solid ${isAnswer?'#10b981':isMyWrong?'#ef4444':'#e8e9ef'}`, background: isAnswer?'#ecfdf5':isMyWrong?'#fef2f2':'#f8f8fc', fontSize:13, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                              <span style={{ color: isAnswer?'#059669':isMyWrong?'#ef4444':'#555' }}>{opt}</span>
                              {isAnswer && <span style={{ fontSize:11, color:'#059669', fontWeight:800 }}>✓ 정답</span>}
                              {isMyWrong && <span style={{ fontSize:11, color:'#ef4444', fontWeight:800 }}>← 내 답</span>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {/* 단답식·서술형은 보기가 없으므로 정답과 내 답을 직접 보여준다 */}
                    {!item.options && (
                      <div style={{ display:'flex', flexDirection:'column', gap:6, marginBottom:12 }}>
                        <div style={{ padding:'10px 14px', borderRadius:12, border:'1.5px solid #10b981', background:'#ecfdf5', fontSize:13, display:'flex', justifyContent:'space-between', alignItems:'center', gap:12 }}>
                          <span style={{ color:'#059669', fontWeight:700, flexShrink:0 }}>정답</span>
                          <span style={{ color:'#065f46', textAlign:'right' }}>{item.answer}</span>
                        </div>
                        {item.myAnswer != null && item.myAnswer !== '' && (
                          <div style={{ padding:'10px 14px', borderRadius:12, border:'1.5px solid #ef4444', background:'#fef2f2', fontSize:13, display:'flex', justifyContent:'space-between', alignItems:'center', gap:12 }}>
                            <span style={{ color:'#ef4444', fontWeight:700, flexShrink:0 }}>내 답</span>
                            <span style={{ color:'#7f1d1d', textAlign:'right' }}>{item.myAnswer}</span>
                          </div>
                        )}
                      </div>
                    )}
                    {/* 해설 */}
                    <div style={{ background:'#f5f3ff', borderRadius:14, padding:'12px 14px', border:'1px solid #ddd6fe' }}>
                      <p style={{ margin:'0 0 4px', fontSize:11, fontWeight:700, color:'#6366f1' }}>💡 해설</p>
                      <p style={{ margin:0, fontSize:13, color:'#374151', lineHeight:1.6 }}>{item.explanation}</p>
                    </div>
                  </div>
                )}

                <div style={{ marginTop:8, fontSize:12, color:'#68758a', textAlign:'right' }}>
                  {selected?.id === item.id ? '▲ 접기' : '▼ 해설 보기'}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
