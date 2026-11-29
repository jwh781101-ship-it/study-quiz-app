'use client';
import { useEffect, useRef, useState } from 'react';
import { processImages, aiRequest } from './lib/client';

// 임시 계약: 전송 이미지의 표시 방향 기준 0..1 정규화 사각형.
// 불확실한 좌표는 null이다. 학생 답안 판정과 정답 선택지 위치는 별도로 확인한다.
function validBox(box, maxWidth = 0.6, maxHeight = 0.35) {
  return box && [box.x, box.y, box.width, box.height].every(Number.isFinite) &&
    box.x >= 0 && box.y >= 0 && box.width > 0 && box.height > 0 &&
    box.x + box.width <= 1 && box.y + box.height <= 1 && box.width < maxWidth && box.height < maxHeight;
}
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
  return { correct: '정답', incorrect: '오답', unanswered: '미작성 · 확인 필요', unclear: '불명확 · 확인 필요' }[status] || '확인 필요';
}
function text(value) { return typeof value === 'string' || typeof value === 'number' ? String(value) : ''; }
function hasCorrectChoiceMark(item) {
  return (item.status === 'incorrect' ? item.confident === true : ['unanswered', 'unclear'].includes(item.status)) &&
    text(item.correctAnswer).trim().length > 0 && !!validBox(item.correctChoiceBox, 0.25, 0.16);
}
function itemNotices(item) {
  const notices = [];
  const graded = ['correct', 'incorrect'].includes(item.status);
  const choiceShown = hasCorrectChoiceMark(item);
  if (graded && item.confident !== true) notices.push('학생 답안 판정이 불확실해 채점 표시를 하지 않았어요.');
  if (graded && item.confident === true && !validBox(item.answerBox)) notices.push('학생 답안의 표시 위치를 확인하지 못했어요.');
  if (['unanswered', 'unclear'].includes(item.status)) {
    notices.push(choiceShown ? '정답 선택지만 체크했어요. 학생 답안은 채점하지 않았으니 직접 확인해 주세요.' : '정답 또는 정답 선택지 위치가 확실하지 않아 체크하지 않았어요. 학생 답안도 직접 확인해 주세요.');
  } else if (item.status === 'incorrect' && item.confident === true && !choiceShown) {
    notices.push('정답 또는 정답 선택지 위치가 확실하지 않아 체크하지 않았어요.');
  }
  return notices;
}
function makeMarks(result, size) {
  if (!size) return [];
  const marks = [];
  const pixels = b => ({ x:b.x*size.width, y:b.y*size.height, w:b.width*size.width, h:b.height*size.height });
  result.results.forEach((item, index) => {
    if (item.confident === true && ['correct', 'incorrect'].includes(item.status) && validBox(item.answerBox)) {
      const { x, y, w, h } = pixels(item.answerBox);
      if (item.status === 'correct') {
        marks.push({ key:index+'-answer', d:`M ${x+w*.53} ${y+h*.07} C ${x+w*.33} ${y+h*.035}, ${x+w*.12} ${y+h*.08}, ${x+w*.075} ${y+h*.25} C ${x+w*.025} ${y+h*.41}, ${x+w*.04} ${y+h*.67}, ${x+w*.12} ${y+h*.79} C ${x+w*.2} ${y+h*.94}, ${x+w*.37} ${y+h*.96}, ${x+w*.56} ${y+h*.93} C ${x+w*.77} ${y+h*.95}, ${x+w*.93} ${y+h*.84}, ${x+w*.95} ${y+h*.63} C ${x+w*.99} ${y+h*.43}, ${x+w*.94} ${y+h*.2}, ${x+w*.83} ${y+h*.13} C ${x+w*.73} ${y+h*.065}, ${x+w*.61} ${y+h*.045}, ${x+w*.48} ${y+h*.075}`, width:Math.max(2.4,Math.min(w,h)*.05), accent:`M ${x+w*.075} ${y+h*.25} C ${x+w*.025} ${y+h*.41}, ${x+w*.04} ${y+h*.67}, ${x+w*.12} ${y+h*.79} M ${x+w*.56} ${y+h*.93} C ${x+w*.77} ${y+h*.95}, ${x+w*.93} ${y+h*.84}, ${x+w*.95} ${y+h*.63}` });
      } else {
        marks.push({ key:index+'-answer', d:`M ${x+w*.13} ${y+h*.83} Q ${x+w*.44} ${y+h*.51} ${x+w*.87} ${y+h*.16}`, width:Math.max(2.4,Math.min(w,h)*.055) });
      }
    }
    if (hasCorrectChoiceMark(item)) {
      const { x, y, w, h } = pixels(item.correctChoiceBox);
      marks.push({ key:index+'-choice', d:`M ${x+w*.12} ${y+h*.52} L ${x+w*.38} ${y+h*.8} L ${x+w*.88} ${y+h*.16}`, width:Math.max(1,Math.min(w,h)*.075) });
    }
  });
  return marks;
}

export default function PhotoGrader({ onBack }) {
  const [image,setImage]=useState(null), [supplement,setSupplement]=useState('');
  const [size,setSize]=useState(null), [result,setResult]=useState(null);
  const [error,setError]=useState(''), [notice,setNotice]=useState('');
  const [processing,setProcessing]=useState(false), [busy,setBusy]=useState(false);
  const camera=useRef(null), gallery=useRef(null), request=useRef(null), sequence=useRef(0), selecting=useRef(false);
  useEffect(() => () => { sequence.current++; request.current?.abort(); }, []);
  const select=async files => {
    if (!files?.length || selecting.current || request.current) return;
    selecting.current=true; setProcessing(true); setError(''); setNotice('');
    const id=++sequence.current;
    try {
      if (files.length!==1 || files[0].type==='image/gif') throw new Error('JPEG, PNG, WebP 사진 한 장을 선택해 주세요.');
      const photos=await processImages(files,0);
      if (id!==sequence.current) return;
      const normalized=await normalizePhoto(photos[0]);
      if (id!==sequence.current) return;
      setImage(normalized); setSize(null); setResult(null);
    } catch(e) { if(id===sequence.current) setError(e.message || '사진을 준비하지 못했어요.'); }
    finally { selecting.current=false; if(id===sequence.current) setProcessing(false); }
  };
  const cancel=() => {
    sequence.current++; request.current?.abort(); request.current=null; setBusy(false);
    setNotice('채점 요청을 취소했어요. 사진과 설명은 유지됩니다.');
  };
  const grade=async () => {
    if (request.current || processing) return;
    if (!image) { setError('채점할 답안 사진을 선택해 주세요.'); return; }
    if (!size) { setError('사진을 아직 표시하지 못했어요. 다시 선택해 주세요.'); return; }
    const controller=new AbortController(), id=++sequence.current;
    request.current=controller; setBusy(true); setError(''); setNotice(''); setResult(null);
    try {
      const data=await aiRequest({ operation:'grade_photo_beta', images:[{base64:image.base64,type:image.type}], supplement:supplement.trim() },controller.signal);
      if (id!==sequence.current || controller.signal.aborted) return;
      if (!data || !Array.isArray(data.results) || !data.results.length || data.results.some(item => !item || typeof item!=='object' || Array.isArray(item))) throw new Error('채점 결과 형식을 확인할 수 없어요. 다시 시도해 주세요.');
      setResult(data);
    } catch(e) {
      if (id===sequence.current && e.name!=='AbortError') setError(e.message || '채점 요청에 실패했어요. 다시 시도해 주세요.');
    } finally { if(id===sequence.current) { request.current=null; setBusy(false); } }
  };
  const marks=result ? makeMarks(result,size) : [];
  return <main className="shell content">
    <style>{`
      @keyframes photo-grader-draw { to { stroke-dashoffset: 0; } }
      .photo-grader-mark { stroke-dasharray: 100; stroke-dashoffset: 100; animation: photo-grader-draw .65s ease-out forwards; }
      @media (prefers-reduced-motion: reduce) { .photo-grader-mark { animation: none; stroke-dashoffset: 0; } }
    `}</style>
    <div className="screenhead">{onBack && <button className="back" aria-label="이전으로" onClick={() => {sequence.current++;request.current?.abort();onBack();}}>‹</button>}<h1>사진 답안 채점 <small>베타</small></h1></div>
    <div className="notice">AI 채점은 틀릴 수 있어요. 결과와 원본 답안을 꼭 확인해 주세요.</div>
    {error && <div className="error" role="alert">{error}</div>}
    {notice && <p role="status">{notice}</p>}
    <section className="card" aria-busy={processing || busy}>
      <h2>답안 사진</h2><p className="muted">사진 1장, 20MB 이하. JPEG, PNG, WebP를 지원해요.</p>
      <input ref={camera} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={e => {const files=e.target.files;select(files);e.target.value='';}}/>
      <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => {const files=e.target.files;select(files);e.target.value='';}}/>
      <div className="row"><button type="button" className="secondary" disabled={processing || busy} onClick={() => camera.current?.click()}>사진 촬영</button><button type="button" className="secondary" disabled={processing || busy} onClick={() => gallery.current?.click()}>갤러리 선택</button></div>
      {processing && <p role="status">사진을 준비하고 있어요.</p>}
      {image && <><div style={{position:'relative',width:'100%',lineHeight:0,margin:'16px 0'}}>
        <img src={image.preview} alt="선택한 학생 답안 사진" onLoad={e => setSize({width:e.currentTarget.naturalWidth,height:e.currentTarget.naturalHeight})} onError={() => {setSize(null);setError('사진을 표시하지 못했어요. 다시 선택해 주세요.');}} style={{display:'block',width:'100%',height:'auto'}}/>
        {size && marks.length>0 && <svg aria-hidden="true" viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>{marks.map((m,i)=><g key={m.key} fill="none" stroke="#c72c2c" strokeLinecap="round" strokeLinejoin="round"><path d={m.d} pathLength="100" className="photo-grader-mark" style={{animationDelay:`${i*.72}s`}} strokeWidth={m.width} opacity=".78"/>{m.accent && <path d={m.accent} pathLength="100" className="photo-grader-mark" style={{animationDelay:`${i*.72}s`}} strokeWidth={m.width*1.65} opacity=".26"/>}</g>)}</svg>}
      </div><button type="button" className="secondary" disabled={processing || busy} onClick={() => {setImage(null);setSize(null);setResult(null);setError('');}}>사진 삭제</button></>}
      <label className="label" htmlFor="photo-grader-supplement">추가 설명 (선택)</label><textarea id="photo-grader-supplement" value={supplement} disabled={busy} onChange={e => {setSupplement(e.target.value);setResult(null);}} placeholder="채점에 필요한 설명을 입력하세요"/>
    </section>
    {busy ? <div className="card" role="status"><p>사진 속 답안을 채점하고 있어요.</p><button type="button" className="secondary" onClick={cancel}>요청 취소</button></div> : <button type="button" className="primary full" disabled={processing} onClick={grade}>채점하기</button>}
    {result && <section className="card" aria-label="채점 결과"><h2>채점 결과</h2>
      {!marks.length && <p className="muted">확실하게 표시할 수 있는 채점 결과나 정답 선택지 위치가 없어 사진 위 표시는 생략했어요. 아래 결과를 확인해 주세요.</p>}
      <ol>{result.results.map((item,i)=><li key={i} style={{margin:'0 0 18px',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><strong>{text(item.number) ? text(item.number)+'번 · ' : ''}{label(item.status)}</strong>{item.confident!==true && ['correct','incorrect'].includes(item.status) && <span> (확인 필요)</span>}{text(item.studentAnswer) && <div>학생 답: {text(item.studentAnswer)}</div>}{text(item.correctAnswer) && <div>정답: {text(item.correctAnswer)}</div>}<div>{text(item.explanation) || (['unclear','unanswered'].includes(item.status) ? '사진의 답안을 직접 확인해 주세요.' : '상세 설명이 제공되지 않았어요.')}</div>{itemNotices(item).map((notice,n)=><div key={n}>{notice}</div>)}</li>)}</ol>
    </section>}
  </main>;
}
