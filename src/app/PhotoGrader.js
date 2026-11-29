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
function hasNumberMark(item) {
  return !!validBox(item.questionNumberBox, 0.2, 0.12) &&
    (item.status === 'unanswered' || (item.confident === true && ['correct', 'incorrect'].includes(item.status)));
}
function itemNotices(item) {
  const notices = [];
  const graded = ['correct', 'incorrect'].includes(item.status);
  const choiceShown = hasCorrectChoiceMark(item);
  if (graded && item.confident !== true) notices.push('학생 답안 판정이 불확실해 번호에 채점 표시를 하지 않았어요.');
  if ((item.status === 'unanswered' || (graded && item.confident === true)) && !hasNumberMark(item)) notices.push('문제 번호 위치가 확실하지 않아 번호에 표시하지 않았어요.');
  if (item.status === 'unclear') notices.push('답안이 불명확해 오답 표시를 하지 않았어요. 직접 확인해 주세요.');
  if (['incorrect', 'unanswered', 'unclear'].includes(item.status)) {
    notices.push(choiceShown ? '정답 선택지를 체크했어요. 학생 답안 판정과는 별개예요.' : '정답이나 객관식 정답 선택지 위치가 확실하지 않아 정답 체크를 생략했어요.');
  }
  return notices;
}
function makeMarks(result, size) {
  if (!size) return [];
  const marks = [];
  const pixels = b => ({ x:b.x*size.width, y:b.y*size.height, w:b.width*size.width, h:b.height*size.height });
  const centers = result.results.filter(item => validBox(item.questionNumberBox, 0.2, 0.12)).map(item => {
    const b=pixels(item.questionNumberBox); return { item, x:b.x+b.w/2, y:b.y+b.h/2 };
  });
  result.results.forEach((item, index) => {
    if (hasNumberMark(item)) {
      const b=pixels(item.questionNumberBox), cx=b.x+b.w/2, cy=b.y+b.h/2;
      const unit=Math.min(size.width,size.height);
      let rx=Math.max(b.w*.8,unit*.012), ry=Math.max(b.h*.8,unit*.012);
      rx=Math.min(rx,unit*.045); ry=Math.min(ry,unit*.045);
      // 이웃 번호 중심까지의 거리를 고려해 표시가 다른 문항을 침범하는 것을 줄인다.
      for (const other of centers) if (other.item !== item) {
        const distance=Math.hypot(other.x-cx,other.y-cy);
        if (distance > 0) { const cap=distance*.38; rx=Math.min(rx,cap); ry=Math.min(ry,cap); }
      }
      rx=Math.min(rx,cx,size.width-cx); ry=Math.min(ry,cy,size.height-cy);
      if (rx>0 && ry>0) {
        const width=Math.max(unit*.003, Math.min(rx,ry)*.18);
        const d=item.status === 'correct'
          ? `M ${cx} ${cy-ry} C ${cx+rx*1.33} ${cy-ry}, ${cx+rx*1.33} ${cy+ry}, ${cx} ${cy+ry} C ${cx-rx*1.33} ${cy+ry}, ${cx-rx*1.33} ${cy-ry}, ${cx} ${cy-ry}`
          : `M ${cx-rx*.85} ${cy+ry*.85} L ${cx+rx*.85} ${cy-ry*.85}`;
        marks.push({ key:index+'-number', d, width });
      }
    }
    if (hasCorrectChoiceMark(item)) {
      const { x, y, w, h } = pixels(item.correctChoiceBox);
      marks.push({ key:index+'-choice', d:`M ${x+w*.12} ${y+h*.52} L ${x+w*.38} ${y+h*.8} L ${x+w*.88} ${y+h*.16}`, width:Math.max(Math.min(size.width,size.height)*.002,Math.min(w,h)*.075) });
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

      </div><button type="button" className="secondary" disabled={processing || busy} onClick={() => {setImage(null);setSize(null);setResult(null);setError('');}}>사진 삭제</button></>}
      <label className="label" htmlFor="photo-grader-supplement">추가 설명 (선택)</label><textarea id="photo-grader-supplement" value={supplement} disabled={busy} onChange={e => {setSupplement(e.target.value);setResult(null);}} placeholder="채점에 필요한 설명을 입력하세요"/>
    </section>
    {busy ? <div className="card" role="status"><p>사진 속 답안을 채점하고 있어요.</p><button type="button" className="secondary" onClick={cancel}>요청 취소</button></div> : <button type="button" className="primary full" disabled={processing} onClick={grade}>채점하기</button>}
    {result && <section className="card" aria-label="채점 결과"><h2>채점 결과</h2>
      {!marks.length && <p className="muted">확실하게 표시할 수 있는 채점 결과나 정답 선택지 위치가 없어 사진 위 표시는 생략했어요. 아래 결과를 확인해 주세요.</p>}
      <div style={{position:'relative',width:'100%',lineHeight:0,margin:'16px 0'}}>
        <img src={image.preview} alt="채점 표시가 겹쳐진 답안 사진" style={{display:'block',width:'100%',height:'auto'}}/>
        {size && marks.length>0 && <svg aria-hidden="true" viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>{marks.map((m,i)=><g key={m.key} fill="none" stroke="#c72c2c" strokeLinecap="round" strokeLinejoin="round"><path d={m.d} pathLength="100" className="photo-grader-mark" style={{animationDelay:`${i*.72}s`}} strokeWidth={m.width} opacity=".78"/>{m.accent && <path d={m.accent} pathLength="100" className="photo-grader-mark" style={{animationDelay:`${i*.72}s`}} strokeWidth={m.width*1.65} opacity=".26"/>}</g>)}</svg>}
      </div>
    </section>}
    {result && <section className="card" aria-label="문제 풀이"><h2>문제 풀이</h2>
      <ol>{result.results.map((item,i)=><li key={i} style={{margin:'0 0 18px',whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><strong>{text(item.number) ? text(item.number)+'번 · ' : ''}{label(item.status)}</strong>{item.confident!==true && ['correct','incorrect'].includes(item.status) && <span> (확인 필요)</span>}<div>학생 답: {text(item.studentAnswer) || (item.status === 'unanswered' ? '미작성' : '확인 필요')}</div><div>정답: {text(item.correctAnswer) || '확인 필요'}</div><div>{text(item.explanation) || (['unclear','unanswered'].includes(item.status) ? '사진의 답안을 직접 확인해 주세요.' : '상세 설명이 제공되지 않았어요.')}</div>{itemNotices(item).map((notice,n)=><div key={n}>{notice}</div>)}</li>)}</ol>
    </section>}
  </main>;
}
