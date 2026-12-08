'use client';
import { useEffect, useRef, useState } from 'react';
import UsageBadge from './UsageBadge';
import { processImages, aiRequest } from './lib/client';
import { requestWithJob, resumeJob, clearActiveJob, saveJobPhoto, readJobPhoto, clearJobPhoto } from './lib/job-client';
import { buildMarks, gradeCounts, marksSummary, MARK_COLOR, numberMarkKind, hasChoiceMark, answerText } from './lib/photo-marks';
import { photoWrongNotes, photoCounts, applyPhotoStats } from './lib/photo-record';
import { queueStudyPush } from './lib/study-sync-client';
import { useProgressScroll } from './lib/use-progress-focus';

// Rotate pixels to the browser-displayed orientation and strip EXIF before upload.
async function normalizePhoto(photo) {
  const img = new Image();
  await new Promise((resolve, reject) => { img.onload=resolve; img.onerror=()=>reject(new Error('사진을 읽지 못했어요.')); img.src=photo.preview; });
  const canvas=document.createElement('canvas'); const scale=Math.min(1,3000/Math.max(img.naturalWidth,img.naturalHeight)); canvas.width=Math.max(1,Math.round(img.naturalWidth*scale)); canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('사진을 처리하지 못했어요.');
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('사진을 처리하지 못했어요.')),'image/jpeg',0.92));
  return (await processImages([new File([blob],'answer.jpg',{type:'image/jpeg'})],0))[0];
}
function label(status) {
  return { correct: '정답', incorrect: '오답', unanswered: '미작성', unclear: '확인 필요' }[status] || '확인 필요';
}
const PHOTO_SUBJECTS = ['국어', '영어', '수학', '과학', '사회', '역사', '기술·가정', '도덕', '기타'];
const PHOTO_GRADES = ['초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3'];
function text(value) { return typeof value === 'string' || typeof value === 'number' ? String(value) : ''; }
function itemNotices(item) {
  const notices = [];
  const graded = ['correct', 'incorrect'].includes(item.status);
  if (graded && item.confident !== true) notices.push('학생 답안 판정이 불확실해 번호에 채점 표시를 하지 않았어요.');
  if (!numberMarkKind(item) && (item.status === 'unanswered' || (graded && item.confident === true))) notices.push('문제 번호 위치를 확인하지 못해 번호 표시를 생략했어요.');
  if (item.status === 'unclear') notices.push('답안이 불명확해 오답 표시 없이 두었어요. 사진에서 직접 확인해 주세요.');
  if (['incorrect', 'unanswered', 'unclear'].includes(item.status) && !hasChoiceMark(item)) notices.push('정답 선택지 위치를 확인하지 못해 정답 체크는 생략했어요.');
  return notices;
}
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('사진을 불러오지 못했어요.'));
    img.src = src;
  });
}

export default function PhotoGrader({ onBack }) {
  const [image,setImage]=useState(null), [supplement,setSupplement]=useState('');
  const [subject,setSubject]=useState('기타'), [gradeLevel,setGradeLevel]=useState('중2'), [recorded,setRecorded]=useState('');
  const [size,setSize]=useState(null), [result,setResult]=useState(null);
  const [error,setError]=useState(''), [notice,setNotice]=useState('');
  const [processing,setProcessing]=useState(false), [busy,setBusy]=useState(false), [elapsed,setElapsed]=useState(0);
  const [selected,setSelected]=useState(null), [saving,setSaving]=useState(false);
  const camera=useRef(null), gallery=useRef(null), request=useRef(null), sequence=useRef(0), selecting=useRef(false), recordedOnce=useRef(false);
  // 채점 결과를 오답노트·학습 통계에 한 번만 적는다. 기기 저장이 안 되면 알려 준다.
  const record = (data, info) => {
    if (recordedOnce.current) return;
    recordedOnce.current = true;
    const counts = photoCounts(data);
    if (!counts.total) { setRecorded('채점한 문항이 없어 오답노트와 통계에 넣지 않았어요.'); return; }
    const date = new Date().toLocaleDateString('ko-KR');
    const notes = photoWrongNotes(data, { subject: info.subject, grade: info.grade, date, now: Date.now() });
    try {
      let oldNotes = [];
      const rawNotes = localStorage.getItem('wrongNote');
      if (rawNotes !== null) { oldNotes = JSON.parse(rawNotes); if (!Array.isArray(oldNotes)) throw new Error('invalid'); }
      if (notes.length) localStorage.setItem('wrongNote', JSON.stringify([...notes, ...oldNotes].slice(0, 100)));
      let oldStats = {};
      const rawStats = localStorage.getItem('studyStats');
      if (rawStats !== null) { oldStats = JSON.parse(rawStats); if (!oldStats || typeof oldStats !== 'object' || Array.isArray(oldStats)) throw new Error('invalid'); }
      const nextStats = applyPhotoStats(oldStats, { subject: info.subject, counts, date });
      if (nextStats) localStorage.setItem('studyStats', JSON.stringify(nextStats));
      queueStudyPush();
      setRecorded(notes.length
        ? '오답 ' + notes.length + '개를 오답노트에 저장하고, 학습 통계에 ' + counts.total + '문항(정답 ' + counts.correct + ')을 반영했어요.'
        : '이번 채점에는 오답이 없었어요. 학습 통계에 ' + counts.total + '문항(정답 ' + counts.correct + ')을 반영했어요.');
    } catch {
      setRecorded('오답노트·통계에 저장하지 못했어요. 기기 저장 공간을 확인해 주세요.');
    }
  };
  useEffect(() => () => { sequence.current++; request.current?.abort(); }, []);
  // 화면을 떠나 있어도 서버는 채점을 계속한다. 돌아오면 사진과 결과를 그대로 복원한다.
  useEffect(() => {
    let live=true; const ctrl=new AbortController(); request.current=ctrl;
    (async()=>{
      try{
        const out=await resumeJob('photo_grade',{signal:ctrl.signal,onPending:()=>{if(live)setBusy(true)}});
        if(!live||!out)return;
        if(out.status==='error'){setError(out.error);clearJobPhoto('photo_grade');return}
        const data=out.result;
        if(!data||!Array.isArray(data.results)||!data.results.length){setError('채점 결과를 확인하지 못했어요. 다시 시도해 주세요.');clearJobPhoto('photo_grade');return}
        const photo=readJobPhoto('photo_grade');
        if(photo){setImage(photo);try{const img=await loadImage(photo.preview);if(live)setSize({width:img.naturalWidth,height:img.naturalHeight});}catch{}const saved=out.job?.meta?.supplement;if(typeof saved==='string')setSupplement(saved);}
        const savedSubject=out.job?.meta?.subject, savedGrade=out.job?.meta?.grade;
        if(typeof savedSubject==='string'&&PHOTO_SUBJECTS.includes(savedSubject))setSubject(savedSubject);
        if(typeof savedGrade==='string'&&PHOTO_GRADES.includes(savedGrade))setGradeLevel(savedGrade);
        setResult(data);
        if(live)record(data,{subject:PHOTO_SUBJECTS.includes(savedSubject)?savedSubject:'기타',grade:PHOTO_GRADES.includes(savedGrade)?savedGrade:'중2'});
        if(!photo)setNotice('채점 결과를 복원했어요. 결과 이미지를 보려면 같은 사진을 다시 선택해 주세요.');
      }catch(e){if(live&&e.name!=='AbortError')setError(e.message||'채점을 이어받지 못했어요.')}
      finally{if(live){request.current=null;setBusy(false)}}
    })();
    return ()=>{live=false;ctrl.abort();if(request.current===ctrl)request.current=null};
  }, []);
  useEffect(() => { setSelected(null); setSaving(false); }, [result, image]);
  useEffect(() => { if (!busy) return undefined; const start=Date.now(); setElapsed(0); const id=setInterval(()=>setElapsed(Math.floor((Date.now()-start)/1000)),1000); return ()=>clearInterval(id); }, [busy]);
  // 채점을 시작하면 아래쪽 버튼 위치와 상관없이 진행 카드가 바로 보이게 하고, 채점이 끝나면 결과 상단으로 이동한다.
  useProgressScroll(busy);
  useProgressScroll(!!result);
  const select=async files => {
    if (!files?.length || selecting.current || request.current) return;
    selecting.current=true; setProcessing(true); setError(''); setNotice(''); setResult(null); setSelected(null); setRecorded(''); recordedOnce.current=false;
    const id=++sequence.current;
    try {
      if (files.length!==1 || files[0].type==='image/gif') throw new Error('JPEG, PNG, WebP 사진 한 장을 선택해 주세요.');
      const photos=await processImages(files,0);
      if (id!==sequence.current) return;
      const normalized=await normalizePhoto(photos[0]);
      if (id!==sequence.current) return;
      setImage(normalized); setSize(null);
    } catch(e) { if(id===sequence.current) setError(e.message || '사진을 준비하지 못했어요.'); }
    finally { selecting.current=false; if(id===sequence.current) setProcessing(false); }
  };
  const cancel=() => {
    sequence.current++; request.current?.abort(); request.current=null; setBusy(false);
    clearActiveJob('photo_grade'); clearJobPhoto('photo_grade');
    setNotice('채점 요청을 취소했어요. 사진과 설명은 유지됩니다.');
  };
  const grade=async () => {
    if (request.current || processing) return;
    if (!image) { setError('채점할 답안 사진을 선택해 주세요.'); return; }
    if (!size) { setError('사진을 아직 표시하지 못했어요. 다시 선택해 주세요.'); return; }
    const controller=new AbortController(), id=++sequence.current;
    request.current=controller; setBusy(true); setError(''); setNotice(''); setResult(null); setSelected(null); setRecorded(''); recordedOnce.current=false;
    saveJobPhoto('photo_grade', image);
    try {
      const out=await requestWithJob('photo_grade',{ operation:'grade_photo_beta', images:[{base64:image.base64,type:image.type}], supplement:supplement.trim() },{signal:controller.signal,meta:{supplement:supplement.trim(),subject,grade:gradeLevel}});
      if (id!==sequence.current || controller.signal.aborted) return;
      const data=out.data;
      if (!data || !Array.isArray(data.results) || !data.results.length || data.results.some(item => !item || typeof item!=='object' || Array.isArray(item))) throw new Error('채점 결과 형식을 확인할 수 없어요. 다시 시도해 주세요.');
      clearJobPhoto('photo_grade');
      setResult(data);
      record(data, { subject, grade: gradeLevel });
    } catch(e) {
      if (id===sequence.current && e.name!=='AbortError') { clearJobPhoto('photo_grade'); setError(e.message || '채점 요청에 실패했어요. 다시 시도해 주세요.'); }
    } finally { if(id===sequence.current) { request.current=null; setBusy(false); } }
  };
  const toggle=index => setSelected(prev => prev===index ? null : index);
  const resetPhoto=() => { clearActiveJob('photo_grade'); clearJobPhoto('photo_grade'); setImage(null); setSize(null); setResult(null); setSelected(null); setError(''); setNotice(''); setSupplement(''); setRecorded(''); recordedOnce.current=false; };
  const marks=result ? buildMarks(result,size,selected) : [];
  const counts=result ? gradeCounts(result.results) : null;
  const saveImage=async () => {
    if (!result || !size || !image || saving) return;
    setSaving(true); setError('');
    try {
      const img=await loadImage(image.preview);
      const canvas=document.createElement('canvas'); canvas.width=size.width; canvas.height=size.height;
      const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('no-canvas');
      ctx.fillStyle='#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for (const mark of marks) {
        if (mark.badge) {
          const { x, y, w, h, fontSize, label: text2 } = mark.badge;
          ctx.save();
          ctx.fillStyle='rgba(255,253,247,.94)';
          ctx.strokeStyle=MARK_COLOR; ctx.lineWidth=Math.max(1.2,h*0.06);
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x,y,w,h,h*0.3); else ctx.rect(x,y,w,h);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle=MARK_COLOR; ctx.font=`700 ${fontSize}px "Jua","Pretendard",sans-serif`;
          ctx.textBaseline='middle'; ctx.fillText(text2,x+h*0.35,y+h*0.54,w-h*0.6);
          ctx.restore();
          continue;
        }
        ctx.save();
        ctx.strokeStyle=mark.color || MARK_COLOR; ctx.lineCap='round'; ctx.lineJoin='round';
        for (const p of mark.paths) {
          ctx.globalAlpha=p.opacity ?? 0.8; ctx.lineWidth=p.width;
          try { ctx.stroke(new Path2D(p.d)); } catch { /* Path2D 미지원 시 저장 중단 */ throw new Error('no-path'); }
        }
        ctx.restore();
      }
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if (!blob) throw new Error('no-blob');
      const url=URL.createObjectURL(blob);
      const link=document.createElement('a');
      link.href=url; link.download='채점결과-'+new Date().toISOString().slice(0,10)+'.png';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),4000);
      setNotice('채점 결과 이미지를 저장했어요.');
    } catch {
      setError('채점 이미지를 저장하지 못했어요. 사진을 길게 눌러 저장해 주세요.');
    } finally { setSaving(false); }
  };
  return <main className="shell content">
    <style>{`
      @keyframes photo-grader-draw { to { stroke-dashoffset: 0; } }
      .photo-grader-mark { stroke-dasharray: 100; stroke-dashoffset: 100; animation: photo-grader-draw .7s ease-out forwards; }
      @media (prefers-reduced-motion: reduce) { .photo-grader-mark { animation: none; stroke-dashoffset: 0; } }
      .grade-sheet { position: relative; width: 100%; line-height: 0; margin: 14px 0 6px; border: 1px solid #e0e7df; border-radius: 14px; overflow: hidden; background: #fff; }
      .grade-sheet img { display: block; width: 100%; height: auto; }
      .grade-sheet svg { position: absolute; inset: 0; width: 100%; height: 100%; }
      .grade-head { display: flex; gap: 12px; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; }
      .grade-head h2 { margin: 0 0 4px; }
      .grade-save { flex: none; min-height: 44px; padding: 0 14px; font-size: 13px; }
      .grade-summary { display: inline-flex; gap: 6px; flex-wrap: wrap; align-items: center; margin: 10px 0 2px; font-size: 13px; font-weight: 700; color: #b31822; background: #fdeff0; border: 1px solid #f6d4d7; border-radius: 10px; padding: 7px 11px; }
      .grade-legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12px; color: #4f6057; margin: 8px 0 0; }
      .grade-legend b { color: #b31822; font-size: 15px; margin-right: 3px; }
      .grade-list { list-style: none; padding: 0; margin: 12px 0 0; display: grid; gap: 9px; }
      .grade-row { width: 100%; text-align: left; background: #fff; border: 1px solid #e0e7df; border-radius: 14px; padding: 13px 14px; font: inherit; color: inherit; display: grid; gap: 4px; min-height: 0; }
      .grade-row:hover { border-color: #d9a6aa; }
      .grade-row.on { border-color: ${MARK_COLOR}; background: #fff7f7; box-shadow: 0 0 0 2px rgba(207,31,42,.12); }
      .grade-row-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .grade-row-head strong { font-size: 15px; }
      .grade-tag { font-size: 12px; font-weight: 700; border-radius: 8px; padding: 3px 8px; background: #eef1ec; color: #36463e; }
      .grade-tag.correct { background: #fdecee; color: #b31822; }
      .grade-tag.incorrect, .grade-tag.unanswered { background: #f4f6f3; color: #36463e; }
      .grade-tag.unclear { background: #fff4e2; color: #8a5a12; }
      .grade-answer { font-size: 12px; font-weight: 700; color: #b31822; margin-left: auto; }
      .grade-line { font-size: 14px; color: #394941; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
      .grade-explain { color: #4f6057; }
      .grade-hint { font-size: 12px; color: #7a4b50; font-weight: 600; }
      .grade-notice { font-size: 12px; color: #7a4b50; line-height: 1.5; }
    `}</style>
    <div className="screenhead">{onBack && <button className="back" aria-label="이전으로" onClick={() => {sequence.current++;request.current?.abort();onBack();}}>‹</button>}<h1>사진 답안 채점</h1><span style={{marginLeft:'auto'}}><UsageBadge/></span></div>
    <div className="notice">AI 채점은 틀릴 수 있어요. 결과와 원본 답안을 꼭 확인해 주세요.</div>
    {error && <div className="error" role="alert">{error}</div>}
    {notice && <p role="status">{notice}</p>}
    {busy && <div className="card loading" role="status" aria-live="polite"><div className="spinner"/><h2>사진 속 답안을 채점하고 있어요.</h2><p className="muted">경과 {elapsed}초 · 화면을 떠나도 채점은 계속되고, 돌아오면 결과를 보여드려요.</p><button type="button" className="secondary" onClick={cancel}>요청 취소</button></div>}
    <section className="card" aria-busy={processing || busy} hidden={busy || !!result}>
      <h2>답안 사진</h2><p className="muted">사진 1장, 20MB 이하. JPEG, PNG, WebP를 지원해요.</p>
      <input ref={camera} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={e => {const files=e.target.files;select(files);e.target.value='';}}/>
      <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => {const files=e.target.files;select(files);e.target.value='';}}/>
      <div className="row"><button type="button" className="secondary" disabled={processing || busy} onClick={() => camera.current?.click()}>사진 촬영</button><button type="button" className="secondary" disabled={processing || busy} onClick={() => gallery.current?.click()}>갤러리 선택</button></div>
      {processing && <p role="status">사진을 준비하고 있어요.</p>}
      {image && <><div style={{position:'relative',width:'100%',lineHeight:0,margin:'16px 0'}}>
        <img src={image.preview} alt="선택한 학생 답안 원본 사진" onLoad={e => setSize({width:e.currentTarget.naturalWidth,height:e.currentTarget.naturalHeight})} onError={() => {setSize(null);setError('사진을 표시하지 못했어요. 다시 선택해 주세요.');}} style={{display:'block',width:'100%',height:'auto'}}/>
      </div><button type="button" className="secondary" disabled={processing || busy} onClick={() => {setImage(null);setSize(null);setResult(null);setSelected(null);setError('');setRecorded('');recordedOnce.current=false;}}>사진 삭제</button></>}
      <label className="label" htmlFor="photo-grader-subject">과목</label>
      <select id="photo-grader-subject" value={subject} disabled={busy} onChange={e => setSubject(e.target.value)}>{PHOTO_SUBJECTS.map(item => <option key={item}>{item}</option>)}</select>
      <label className="label" htmlFor="photo-grader-grade" style={{ marginTop: 10 }}>학년</label>
      <select id="photo-grader-grade" value={gradeLevel} disabled={busy} onChange={e => setGradeLevel(e.target.value)}>{PHOTO_GRADES.map(item => <option key={item}>{item}</option>)}</select>
      <p className="muted" style={{ margin: '8px 0 0' }}>채점하면 오답과 미작성 문항이 오답노트에 저장되고, 문항 수와 정답 수가 학습 통계에 반영돼요.</p>
      <label className="label" htmlFor="photo-grader-supplement">추가 설명 (선택)</label><textarea id="photo-grader-supplement" value={supplement} disabled={busy} onChange={e => {setSupplement(e.target.value);setResult(null);setSelected(null);}} placeholder="채점에 필요한 설명을 입력하세요"/>
    </section>
    {!busy && !result && <button type="button" className="primary full" disabled={processing} onClick={grade}>채점하기</button>}
    {result && <section className="card" aria-label="채점 결과 이미지">
      <div className="grade-head"><div><h2>채점 결과 이미지</h2><p className="muted" style={{margin:0}}>정답은 큰 동그라미, 오답과 미작성은 굵은 사선으로 표시했어요.</p></div><span style={{display:'flex',gap:8,flex:'none',flexWrap:'wrap'}}><button type="button" className="secondary grade-save" disabled={saving} onClick={saveImage}>{saving ? '저장 중…' : '이미지로 저장'}</button><button type="button" className="secondary grade-save" onClick={resetPhoto}>다른 답안 채점</button></span></div>
      <div className="grade-summary" role="status">{marksSummary(counts)}{counts.total > 0 && ' · 전체 ' + counts.total + '문항'}</div>
      <div className="grade-sheet">
        <img src={image.preview} alt="붉은 색연필 채점 표시가 그려진 답안 사진"/>
        {size && <svg viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none" role="img" aria-label="붉은 색연필로 채점 표시된 답안 사진">
          <defs>
            <filter id="photo-pencil-texture" x="-15%" y="-15%" width="130%" height="130%">
              <feTurbulence type="fractalNoise" baseFrequency="0.92" numOctaves="2" seed="4" result="noise"/>
              <feDisplacementMap in="SourceGraphic" in2="noise" scale={Math.max(1.5, Math.min(size.width, size.height) * 0.004)} xChannelSelector="R" yChannelSelector="G"/>
            </filter>
          </defs>
          {marks.map((mark,i) => mark.badge
            ? <g key={mark.key}>
                <rect x={mark.badge.x} y={mark.badge.y} width={mark.badge.w} height={mark.badge.h} rx={mark.badge.h*0.3} fill="#fffdf7" fillOpacity="0.94" stroke={mark.color} strokeWidth={Math.max(1.2,mark.badge.h*0.06)}/>
                <text x={mark.badge.x+mark.badge.h*0.35} y={mark.badge.y+mark.badge.h*0.56} fill={mark.color} fontSize={mark.badge.fontSize} fontWeight="700" fontFamily="Jua, Pretendard, sans-serif">{mark.badge.label}</text>
              </g>
            : <g key={mark.key} fill="none" stroke={mark.color} strokeLinecap="round" strokeLinejoin="round" filter="url(#photo-pencil-texture)">
                {mark.paths.map((p,k)=><path key={k} d={p.d} strokeWidth={p.width} opacity={p.opacity} pathLength="100" className="photo-grader-mark" style={{animationDelay:`${Math.min(i*0.12,1.6)}s`}}/>)}
              </g>)}
        </svg>}
      </div>
      <p className="grade-legend"><span><b>◯</b>정답</span><span><b>／</b>오답·미작성</span><span><b>✓</b>목록에서 누른 문제의 정답 번호</span></p>
      <p className="muted" style={{margin:'8px 0 0'}}>아래 문항 목록을 누르면 그 문제의 정답 번호에 붉은 체크가 나타나요. 다시 누르면 사라져요.</p>
    </section>}
    {result && recorded && <p className="muted" role="status" style={{ margin: '10px 0 0' }}>{recorded}</p>}
    {result && <section className="card" aria-label="문항별 채점 결과"><h2>문항별 결과</h2>
      <ol className="grade-list">{result.results.map((item,i)=>{
        const active=selected===i, number=text(item.number), answer=answerText(item);
        return <li key={i}><button type="button" className={'grade-row'+(active?' on':'')} aria-pressed={active} onClick={()=>toggle(i)}>
          <span className="grade-row-head"><strong>{number ? number+'번' : (i+1)+'번째 문항'}</strong><span className={'grade-tag '+(item.status||'')}>{label(item.status)}</span>{item.confident!==true && ['correct','incorrect'].includes(item.status) && <span className="grade-notice">(확인 필요)</span>}{answer && <span className="grade-answer">정답 {answer}</span>}</span>
          <span className="grade-line">학생 답: {text(item.studentAnswer) || (item.status==='unanswered' ? '미작성' : '확인 필요')}</span>
          <span className="grade-line grade-explain">{text(item.explanation) || (['unclear','unanswered'].includes(item.status) ? '사진의 답안을 직접 확인해 주세요.' : '상세 설명이 제공되지 않았어요.')}</span>
          {itemNotices(item).map((message,n)=><span className="grade-notice" key={n}>{message}</span>)}
          <span className="grade-hint">{active ? '사진에 정답 표시를 켰어요' : '눌러서 정답 번호 확인'}</span>
        </button></li>;
      })}</ol>
    </section>}
  </main>;
}
