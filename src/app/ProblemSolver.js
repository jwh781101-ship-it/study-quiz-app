'use client';
import { useState, useRef, useEffect } from 'react';
import UsageBadge from './UsageBadge';
import { processImages, aiRequest } from './lib/client';
import { requestWithJob, resumeJob, clearActiveJob } from './lib/job-client';
import { useProgressScroll } from './lib/use-progress-focus';
import { cropSupplement, ladderSupplement, parseLadderHints, parseUnreadable, solveSupplement, structuredHints, zoomSupplement } from './lib/hints';
import { MAX_ZOOM_SOURCES, gridFor } from './lib/zoom';
import { zoomTiles } from './lib/zoom-client';
import { analyzePhoto, cropManyFromBlob, enlargeTiles, imageSourceBlob } from './lib/photo-tools';
import { CropDialog, Highlight, StepViewer } from './SolveTools';
// 문자열만 React 텍스트로 렌더링한다. HTML, URL, 이미지 문법은 실행하지 않는다.
function inline(text) {
 return <Highlight text={typeof text==='string'?text.replace(/\*\*/g,''):text}/>;
}
// 해석이 모호한 표는 변환하지 않아 텍스트를 그대로 보여준다.
function tableCells(line) {
 if(!line.includes('|')||line.includes('\\|')||line.includes('`'))return null;
 let value=line.trim();
 if(value.startsWith('|'))value=value.slice(1);
 if(value.endsWith('|'))value=value.slice(0,-1);
 return value.split('|').map(cell=>cell.trim());
}
function NaturalResponse({text}) {
 const lines=text.split(/\r\n|\n|\r/),blocks=[];
 for(let i=0;i<lines.length;i++) {
  const header=tableCells(lines[i]),separator=i+1<lines.length?tableCells(lines[i+1]):null;
  if(header&&separator&&header.length===separator.length&&separator.every(cell=>/^:?-{3,}:?$/.test(cell))) {
   const rows=[];let j=i+2;
   while(j<lines.length){const row=tableCells(lines[j]);if(!row||row.length!==header.length)break;rows.push(row);j++}
   blocks.push(<div key={i} style={{maxWidth:'100%',overflowX:'auto',margin:'12px 0'}}><table style={{borderCollapse:'collapse',minWidth:'100%',width:'max-content',textAlign:'left'}}><thead><tr>{header.map((cell,n)=><th key={n} style={{border:'1px solid #c9d7d0',padding:'8px 10px',verticalAlign:'top'}}>{inline(cell)}</th>)}</tr></thead><tbody>{rows.map((row,n)=><tr key={n}>{row.map((cell,k)=><td key={k} style={{border:'1px solid #c9d7d0',padding:'8px 10px',verticalAlign:'top'}}>{inline(cell)}</td>)}</tr>)}</tbody></table></div>);i=j-1;continue;
  }
  const heading=lines[i].match(/^ {0,3}(#{1,6})[ \t]+(.*)$/),item=lines[i].match(/^(\s*)([-+*]|\d+[.)])[ \t]+(.*)$/);
  if(heading)blocks.push(<div role="heading" aria-level={heading[1].length} key={i} style={{fontSize:heading[1].length<=2?'1.2em':'1.08em',fontWeight:700,margin:'12px 0 4px'}}>{inline(heading[2])}</div>);
  else if(item)blocks.push(<div key={i} style={{display:'flex',gap:8,paddingLeft:item[1].length?'1em':0}}><span>{/^\d/.test(item[2])?item[2]:'•'}</span><span>{inline(item[3])}</span></div>);
  else if(/그림\s*해석\s*[:：]/.test(lines[i]))blocks.push(<div key={i} className="fig-note" style={{minHeight:'1.75em'}}>{inline(lines[i])}</div>);
  else blocks.push(<div key={i} style={{minHeight:'1.75em'}}>{inline(lines[i])}</div>);
 }
 return <div aria-label="AI 답변" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',lineHeight:1.75}}>{blocks}</div>;
}
export function AttachedPhotos({images}) {
 return images.length>0&&<details className="card"><summary style={{cursor:'pointer',fontWeight:700}}>첨부한 사진 보기 ({images.length}장)</summary><div style={{display:'grid',gap:12,marginTop:12}}>{images.map((im,i)=><img key={i} src={im.preview} alt={'첨부한 사진 '+(i+1)} style={{display:'block',width:'100%',height:'auto'}}/>)}</div></details>;
}
export function PhotoResponse({result,images,streaming=false,incomplete=false}) {
 const [stepMode,setStepMode]=useState(false);
 return <><AttachedPhotos images={images}/>{result.truncated&&<div className="error" role="alert">답변이 길어 일부가 잘렸을 수 있어요. 사진이나 요청을 나누어 다시 시도해 주세요.</div>}<section className="card" aria-busy={streaming}><h2>{incomplete?'중단된 미완성 답변':'사진 풀이 답변'}</h2>{streaming||incomplete?<div aria-label="답변 내용" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',lineHeight:1.75}}>{result.response}</div>:<><div className="sv-switch" role="group" aria-label="보기 방식"><button className={'choice '+(!stepMode?'on':'')} aria-pressed={!stepMode} onClick={()=>setStepMode(false)}>전체 보기</button><button className={'choice '+(stepMode?'on':'')} aria-pressed={stepMode} onClick={()=>setStepMode(true)}>단계별로 보기</button></div>{stepMode?<StepViewer text={result.response}/>:<NaturalResponse text={result.response}/>}<details style={{marginTop:16}}><summary style={{cursor:'pointer'}}>원문 보기</summary><div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',marginTop:8}}>{result.response}</div></details></>}</section></>;
}

function Solution({ solution, hintOnly, numbered, index, hideProblem }) {
 const [stepMode,setStepMode]=useState(false);
 const canStep=Array.isArray(solution.steps)&&solution.steps.length>0;
 const stepSections=canStep?[{label:'풀이',steps:[...solution.steps.map(s=>({title:s.title||'',text:String(s.content||s.explanation||s),kind:'step'})),{title:'',text:'정답: '+solution.answer,kind:'answer'}]}]:null;
 const hints=solution.hints;
 const hintList=numbered&&Array.isArray(solution.steps)?solution.steps:Array.isArray(hints)?hints:typeof hints==='string'?[hints]:[solution.hint1,solution.hint2,solution.hint3].filter(Boolean);
 return <section aria-label={numbered?`${solution.number ?? index+1}번 문제 풀이`:'문제 풀이'}>
  {!hideProblem&&<div className="card"><h2>{numbered?`${solution.number ?? index+1}번 문제`:'문제'}</h2><p className="question" style={{whiteSpace:'pre-wrap'}}>{solution.problem || '문제 내용을 확인하지 못했어요.'}</p></div>}
  {solution.verification_warning&&<div className="notice" role="status" style={{whiteSpace:'pre-wrap'}}>{solution.verification_warning}</div>}
  {solution.is_valid===false?<div className="card"><h2>확인이 필요해요</h2><p className="sub" style={{whiteSpace:'pre-wrap'}}>{solution.reason || solution.reject_reason || '이 문제를 정확히 읽거나 풀이할 수 없어요. 사진을 확인하거나 문제를 직접 입력해 주세요.'}</p></div>:<>
   {hintOnly?<div className="card"><h2>생각을 돕는 힌트</h2>{hintList.length?hintList.map((h,i)=><p className="sub" style={{whiteSpace:'pre-wrap'}} key={i}>{typeof h==='object'?<>{h.title&&<b>{h.title}<br/></b>}{h.content||h.text||''}</>:h}</p>):<p className="sub">힌트를 확인하지 못했어요. 다시 요청해 주세요.</p>}</div>:<><div className="card"><h2>정답</h2><p className="question" style={{whiteSpace:'pre-wrap'}}>{solution.answer}</p></div><div className="card"><h2>풀이 과정</h2>{canStep&&<div className="sv-switch" role="group" aria-label="보기 방식"><button className={'choice '+(!stepMode?'on':'')} aria-pressed={!stepMode} onClick={()=>setStepMode(false)}>전체 보기</button><button className={'choice '+(stepMode?'on':'')} aria-pressed={stepMode} onClick={()=>setStepMode(true)}>단계별로 보기</button></div>}{canStep&&stepMode?<StepViewer sections={stepSections}/>:Array.isArray(solution.steps)&&solution.steps.map((s,i)=><div key={i}><b>{s.title||'단계 '+(i+1)}</b><p className="sub" style={{whiteSpace:'pre-wrap'}}><Highlight text={String(s.content||s.explanation||s)}/></p></div>)}</div></>}
   {!hintOnly&&solution.key_concept&&<div className="card"><h2>핵심 개념</h2><p className="sub" style={{whiteSpace:'pre-wrap'}}>{solution.key_concept}</p></div>}{!hintOnly&&solution.tip&&<div className="card"><h2>학습 팁</h2><p className="sub" style={{whiteSpace:'pre-wrap'}}>{solution.tip}</p></div>}
  </>}
 </section>
}

// 흐려서 못 읽은 문제를 원본 사진 구역별 확대본으로 다시 푼 결과(또는 진행 상태)를 보여 준다.
function ZoomCard({zoom}) {
 const label=zoom.numbers.join(', ');
 return <section className="card zoom-card" aria-busy={zoom.status==='running'} aria-label="확대해서 다시 풀기">
  <h2>흐리게 보이던 {label}번 · 확대해서 다시 풀기</h2>
  {zoom.status==='running'&&<><p className="muted" role="status">원본 사진을 구역별로 확대해 다시 읽고 있어요.</p>{zoom.partial&&<div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',lineHeight:1.75}}>{zoom.partial}</div>}</>}
  {zoom.status==='done'&&<NaturalResponse text={zoom.response}/>}
  {zoom.status==='skipped'&&<p className="muted" role="status">{zoom.reason==='small'?'올린 사진 자체의 해상도가 낮아 확대해도 더 선명해지지 않아요. 문제에 더 가까이 다가가 다시 찍어 주세요.':zoom.reason==='many'?'사진이 많아 자동으로 확대하지 못했어요. 흐린 문제만 따로 찍어 올려 주세요.':'원본 사진을 확인하지 못해 확대하지 못했어요. 흐린 문제만 따로 찍어 올려 주세요.'}</p>}
  {zoom.status==='error'&&<p className="muted" role="alert">{zoom.message||'확대해서 다시 풀지 못했어요.'}</p>}
 </section>
}

// 힌트를 한 단계씩 열어 스스로 풀어 보게 한다. 마지막 힌트까지 본 뒤에만 풀이 전체를 요청할 수 있다.
function HintLadder({hints,problem,images,full,busy,onFull}) {
 const [shown,setShown]=useState(1);
 const done=shown>=hints.length;
 return <section aria-label="힌트 한 단계씩">
  <AttachedPhotos images={images}/>
  {problem&&<div className="card"><h2>문제</h2><p className="question" style={{whiteSpace:'pre-wrap'}}>{problem}</p></div>}
  <div className="card ladder"><h2>힌트 {shown} / {hints.length}</h2><p className="muted">먼저 힌트 없이 풀어 보고, 막힐 때만 다음 힌트를 열어 보세요.</p>
   <ol className="ladder-list">{hints.slice(0,shown).map((h,i)=><li key={i}><b>힌트 {i+1}</b><p style={{whiteSpace:'pre-wrap'}}>{h}</p></li>)}</ol>
   {!done&&<button className="primary full" onClick={()=>setShown(shown+1)}>다음 힌트 보기</button>}
   {done&&!full&&<button className="secondary full" disabled={busy} onClick={onFull}>{busy?'풀이를 준비하고 있어요':'풀이 전체 보기'}</button>}
  </div>
  {full}
 </section>
}

export default function ProblemSolver({onBack,draft,setDraft}) {
 const [images,setImages]=useState([]),[text,setText]=useState(''),[grade,setGrade]=useState('중2'),[hintOnly,setHintOnly]=useState(false),[step,setStep]=useState('input'),[result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[elapsed,setElapsed]=useState(0),[processing,setProcessing]=useState(false);
 const [resultHint,setResultHint]=useState(false),[ladder,setLadder]=useState(false),[resultLadder,setResultLadder]=useState(false),[full,setFull]=useState(null),[resultId,setResultId]=useState(0),[hideStream,setHideStream]=useState(false),[brief,setBrief]=useState(true),[zoom,setZoom]=useState(null);
 const [cropFor,setCropFor]=useState(null),[cropShot,setCropShot]=useState(null),[cropBusy,setCropBusy]=useState(false);
 const camera=useRef(),gallery=useRef(),req=useRef(null),seq=useRef(0),lock=useRef(false),stream=useRef(null),lastReq=useRef(null),zoomReq=useRef(null),zoomSeq=useRef(0);
 // 돌아왔을 때 서버에서 끝난 풀이를 그대로 복원한다(화면 이동·새로고침·다른 앱 시청 뒤).
 useEffect(()=>{let live=true;const ctrl=new AbortController();req.current=ctrl;(async()=>{try{const out=await resumeJob('solver',{signal:ctrl.signal,onPending:()=>{if(live)setBusy('풀이를 준비하고 있어요')}});if(!live||!out)return;if(out.status==='error'){setError(out.error);return}const data=out.result;if(!data||typeof data!=='object'){setError('풀이 결과를 확인하지 못했어요. 다시 요청해 주세요.');return}setResultHint(!!out.job?.meta?.hintOnly);setResultLadder(!!out.job?.meta?.ladder);setFull(null);setResultId(n=>n+1);setResult(data);setStep('result')}catch(e){if(live&&e.name!=='AbortError')setError(e.message||'풀이를 이어받지 못했어요.')}finally{if(live){req.current=null;setBusy('')}}})();return()=>{live=false;ctrl.abort();if(req.current===ctrl)req.current=null}},[]);
 function stopDraft(partial=''){const current=stream.current;if(!current)return;const text=typeof partial==='string'&&partial.startsWith(current.text)&&partial.length>current.text.length?partial:current.text;setDraft(prev=>prev?.id===current.id?(text?{...prev,text,status:'interrupted'}:null):prev);stream.current=null;}
 useEffect(()=>()=>{seq.current++;req.current?.abort();zoomSeq.current++;zoomReq.current?.abort();stopDraft()},[]);
 useEffect(()=>{if(!busy)return;const start=Date.now();setElapsed(0);const timer=setInterval(()=>setElapsed(Math.floor((Date.now()-start)/1000)),1000);return()=>clearInterval(timer)},[busy]);
 // 풀이를 시작하면 아래쪽 요청 버튼 위치와 상관없이 진행 카드가 바로 보이게 하고, 풀이가 나오면 결과 상단으로 이동한다.
 useProgressScroll(!!busy);
 useProgressScroll(step==='result');
 const cancel=(discard)=>{seq.current++;req.current?.abort();zoomSeq.current++;zoomReq.current?.abort();req.current=null;stopDraft();if(discard)clearActiveJob('solver');setBusy('')};
 const add=async files=>{if(lock.current)return;lock.current=true;setProcessing(true);setError('');try{const arr=await processImages(files,images.length);setImages(prev=>[...prev,...arr]);if(images.length===0&&arr.length===1)setCropFor(0);arr.forEach(im=>{const blob=imageSourceBlob(im);if(!blob)return;analyzePhoto(blob).then(q=>{if(q)setImages(prev=>prev.map(x=>x===im?{...x,quality:q}:x))}).catch(()=>{})})}catch(e){setError(e.message)}finally{lock.current=false;setProcessing(false)}};
 const run=async(label,body,success,opts={})=>{if(req.current)return;const ctrl=new AbortController(),id=++seq.current;req.current=ctrl;if(!opts.keep){zoomSeq.current++;zoomReq.current?.abort();setZoom(null);setResult(null);setResultHint(body.hintOnly);setResultLadder(!!opts.ladder);setFull(null)}setHideStream(!!opts.ladder);setDraft(null);stream.current=null;setBusy(label);setError('');try{const out=await requestWithJob('solver',body,{signal:ctrl.signal,meta:{hintOnly:body.hintOnly,ladder:!!opts.ladder,grade:body.grade,topic:typeof body.sourceText==='string'?body.sourceText.slice(0,80):''},intervalMs:1000,onProgress:t=>{if(id===seq.current&&typeof t==='string'&&t){stream.current={id:'d'+id,text:t};setDraft({id:'d'+id,text:t,status:'streaming'})}}});if(id!==seq.current||ctrl.signal.aborted)return;success(out.data);setDraft(null);stream.current=null}catch(e){if(id===seq.current){if(e.name!=='AbortError')setError(e.message||'요청하지 못했어요. 다시 시도해 주세요.')}}finally{if(id===seq.current){req.current=null;setBusy('')}}};
 const runZoom=async(response,imgs,userText,briefOn)=>{
  if(imgs.some(im=>im.cropped))return;
  const numbers=parseUnreadable(response).numbers;
  if(!numbers.length)return;
  zoomReq.current?.abort();
  const ctrl=new AbortController(),zid=++zoomSeq.current;zoomReq.current=ctrl;
  setZoom({status:'running',numbers,partial:'',response:''});
  try{
   const sources=imgs.map(im=>im.source).filter(Boolean);
   if(!sources.length||sources.length!==imgs.length){setZoom({status:'skipped',numbers,reason:'none'});return}
   if(sources.length>MAX_ZOOM_SOURCES){setZoom({status:'skipped',numbers,reason:'many'});return}
   const grid=gridFor(sources.length),tiles=[];
   for(const file of sources){let out=await zoomTiles(file,{cols:grid.cols,rows:grid.rows,signal:ctrl.signal});if(!out.tiles.length&&out.reason==='small')out=await enlargeTiles(file,{cols:grid.cols,rows:grid.rows,signal:ctrl.signal});if(zid!==zoomSeq.current)return;if(!out.tiles.length){setZoom({status:'skipped',numbers,reason:out.reason==='small'?'small':'none'});return}tiles.push(...out.tiles)}
   const body={operation:'photo_chat_solve',images:tiles.map(({base64,type})=>({base64,type})),supplement:zoomSupplement(userText,numbers,{grid:grid.label,brief:briefOn}),grade,hintOnly:false,engine:'alt'};
   const out=await requestWithJob('solver',body,{signal:ctrl.signal,meta:{zoom:true,hintOnly:false,grade},intervalMs:1000,onProgress:t=>{if(zid===zoomSeq.current&&typeof t==='string')setZoom(prev=>prev&&prev.status==='running'?{...prev,partial:t}:prev)}});
   if(zid!==zoomSeq.current||ctrl.signal.aborted)return;
   const text=typeof out.data?.response==='string'?parseUnreadable(out.data.response).text:'';
   setZoom(text.trim()?{status:'done',numbers,response:text}:{status:'error',numbers,message:'확대해서 읽은 결과를 확인하지 못했어요. 흐린 문제만 따로 찍어 올려 주세요.'});
  }catch(e){if(e.name==='AbortError')return;if(zid===zoomSeq.current)setZoom({status:'error',numbers,message:e.message||'확대해서 다시 풀지 못했어요.'})}
  finally{if(zoomReq.current===ctrl)zoomReq.current=null}
 };
 const start=()=>{if(processing)return;if(!images.length&&!text.trim()){setError('문제 사진을 선택하거나 텍스트를 입력해 주세요.');return}const photo=images.length>0;const useLadder=ladder&&hintOnly;const plain=photo?{operation:'photo_chat_solve',images:images.map(({base64,type})=>({base64,type})),supplement:text,grade,hintOnly}:{operation:'solve',sourceText:text.trim(),grade,hintOnly};const body=useLadder&&photo?{...plain,supplement:ladderSupplement(text)}:photo&&!hintOnly?{...plain,supplement:solveSupplement(text,{brief})}:plain;lastReq.current={...plain,hintOnly:false};run(hintOnly?'힌트를 준비하고 있어요':'풀이를 준비하고 있어요',withCropNote(body),data=>{if(photo){if(typeof data.response!=='string'||!data.response.trim()){setError('사진 답변을 확인하지 못했어요. 다시 시도해 주세요.');return}}else if(data.is_valid===false){setError(data.reject_reason||'이 문제는 처리할 수 없어요.');return}setResultId(n=>n+1);setResult(data);setStep('result');if(photo&&!hintOnly)runZoom(data.response,images,'',brief)},{ladder:useLadder})};
 const origOf=im=>({preview:im.origPreview||im.preview,source:im.origSource||im.source,base64:im.origBase64||im.base64,type:im.origType||im.type});
 // 여러 장일 때: 사진마다 영역만 풀지 전체를 풀지 정해 두고 나중에 한 번에 풀이를 요청한다. 영역을 정하면 그 사진의 전송 내용이 잘라낸 확대본으로 바뀐다.
 const applyCrop=async(index,rect,enhance)=>{const im=images[index];const o=origOf(im);const blob=imageSourceBlob({source:o.source,preview:o.preview});if(!blob){setError('사진을 불러오지 못했어요. 다시 선택해 주세요.');setCropFor(null);return}setCropBusy(true);setError('');try{const crop=await cropManyFromBlob(blob,rect,{enhance});setImages(prev=>prev.map((x,n)=>n===index?{...x,preview:crop.preview,base64:crop.base64,type:crop.type,source:null,cropped:true,origPreview:o.preview,origSource:o.source,origBase64:o.base64,origType:o.type}:x));setCropFor(null)}catch(e){if(e.name!=='AbortError')setError(e.message||'영역을 자르지 못했어요.');setCropFor(null)}finally{setCropBusy(false)}};
 const resetFull=index=>{setImages(prev=>prev.map((x,n)=>n===index&&x.cropped?{...x,preview:x.origPreview,base64:x.origBase64,type:x.origType,source:x.origSource,cropped:false}:x));setCropFor(null)};
 const withCropNote=body=>{if(!body||!images.some(im=>im.cropped)||typeof body.supplement!=='string')return body;const note='[영역 안내] 첨부 이미지 중 일부는 시험지에서 문제 부분만 잘라 확대한 것입니다. 가장자리에 일부만 걸린 이웃 문제는 풀지 마세요. 영역 여러 개를 위아래로 이어 붙인(흰 띠와 회색 가로선으로 나뉜) 이미지는 영역마다 온전한 문제를 모두 풀어 주세요.';return body.supplement.length+note.length+2<=5000?{...body,supplement:body.supplement+'\n\n'+note}:body};
 const solveCrop=async(index,rect,enhance)=>{const im=images[index];const o0=origOf(im);const blob=imageSourceBlob({source:o0.source,preview:o0.preview});if(!blob){setError('사진을 불러오지 못했어요. 다시 선택해 주세요.');setCropFor(null);return}setCropBusy(true);setError('');try{const crop=await cropManyFromBlob(blob,rect,{enhance});setCropFor(null);setCropShot(crop);const useLadder=ladder&&hintOnly;const plain={operation:'photo_chat_solve',images:[{base64:crop.base64,type:crop.type}],supplement:text,grade,hintOnly};const body=useLadder?{...plain,supplement:ladderSupplement(text)}:!hintOnly?{...plain,supplement:cropSupplement(text,{brief,multi:Array.isArray(rect)})}:plain;lastReq.current={...plain,hintOnly:false};run(hintOnly?'힌트를 준비하고 있어요':'영역을 풀고 있어요',body,data=>{if(typeof data.response!=='string'||!data.response.trim()){setError('사진 답변을 확인하지 못했어요. 다시 시도해 주세요.');return}setResultId(n=>n+1);setResult(data);setStep('result')},{ladder:useLadder})}catch(e){if(e.name!=='AbortError')setError(e.message||'영역을 자르지 못했어요.');setCropFor(null)}finally{setCropBusy(false)}};
 const retryAlt=()=>{const base=lastReq.current;if(!base)return;const body={...base,supplement:cropShot?cropSupplement(text,{brief,multi:(cropShot.count||0)>1}):solveSupplement(text,{brief}),engine:'alt'};run('다른 AI로 다시 풀고 있어요',body,data=>{if(typeof data.response!=='string'||!data.response.trim()){setError('사진 답변을 확인하지 못했어요. 다시 시도해 주세요.');return}setResultId(n=>n+1);setResult(data);setStep('result');if(!cropShot)runZoom(data.response,images,'',brief)})};
 const showFull=()=>{const base=lastReq.current;if(!base)return;run('풀이를 준비하고 있어요',base,data=>{if(typeof data.response==='string'){if(!data.response.trim()){setError('풀이를 확인하지 못했어요. 다시 시도해 주세요.');return}setFull({kind:'photo',data})}else if(data.is_valid===false){setError(data.reject_reason||'이 문제는 풀이를 확정할 수 없어요.')}else setFull({kind:'text',data})},{keep:true})};
 return <main className="shell content"><div className="screenhead"><button className="back" aria-label="이전으로" onClick={()=>{if(busy)cancel(false);if(step==='result')setStep('input');else onBack()}}>‹</button><h1>문제 풀이 도우미</h1><span style={{marginLeft:'auto'}}><UsageBadge/></span></div>{busy&&(draft?.status==='streaming'&&draft.text&&!hideStream?<><p className="muted"><span role="status">답변을 작성하고 있어요.</span> <span aria-hidden="true">경과 {elapsed}초</span></p><PhotoResponse result={{response:draft.text}} images={images} streaming/><button className="secondary full" onClick={cancel}>요청 취소</button></>:<div className="card loading" role="status"><div className="spinner"/><h2>{busy}</h2><p className="muted">경과 {elapsed}초 · 화면을 떠나도 풀이는 계속돼요.</p><button className="secondary" onClick={()=>cancel(true)}>요청 취소</button></div>)}{error&&<div className="error" role="alert">{error}</div>}<>
 {step==='input'&&!busy&&<>{draft?.status==='interrupted'&&draft.text&&!hideStream&&<PhotoResponse result={{response:draft.text}} images={[]} incomplete/>}<div className="card"><h2>풀어볼 문제를 알려주세요</h2><p className="muted">사진 최대 5장, 한 장당 20MB 이하. JPEG, PNG, WebP, GIF를 지원해요.</p><input ref={camera} type="file" accept="image/jpeg,image/png,image/webp,image/gif" capture="environment" hidden onChange={e=>{add(e.target.files);e.target.value=''}}/><input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={e=>{add(e.target.files);e.target.value=''}}/><div className="row"><button className="secondary" disabled={processing} onClick={()=>camera.current?.click()}>사진 촬영</button><button className="secondary" disabled={processing} onClick={()=>gallery.current?.click()}>갤러리 선택</button></div>{processing&&<p className="muted" role="status">사진을 준비하고 있어요...</p>}<div className="images">{images.map((im,i)=><div className={'thumb'+(im.cropped?' cropped':'')} key={i}><img src={im.preview} alt={'선택한 사진 '+(i+1)}/><button aria-label={'사진 '+(i+1)+' 삭제'} onClick={()=>setImages(prev=>prev.filter((_,n)=>n!==i))}>×</button></div>)}</div>{images.map((im,i)=>im.quality&&im.quality.warnings.map(w=><p key={i+w.key} className="muted photo-warn" role="status">{images.length>1?'사진 '+(i+1)+': ':''}{w.text}</p>))}{images.length>0&&<div className="photo-modes">{images.length>1&&<p className="muted">사진마다 영역만 풀지 전체를 풀지 정한 뒤, 아래 버튼으로 한 번에 풀어요. 정하지 않은 사진은 전체를 풀어요.</p>}{images.map((im,i)=><div className="photo-mode" key={i}><span className="pm-label">{images.length>1?'사진 '+(i+1):'사진'}</span><span className={'pm-state '+(im.cropped?'crop':'')}>{im.cropped?'영역만 풀기':'전체 풀이'}</span><button className="secondary" disabled={processing||cropBusy} onClick={()=>setCropFor(i)}>{im.cropped?'영역 다시 지정':images.length>1?'영역 지정':'문제 영역 골라 풀기'}</button>{im.cropped&&<button className="secondary" onClick={()=>resetFull(i)}>전체로</button>}</div>)}</div>}{cropBusy&&<p className="muted" role="status">영역을 자르고 있어요...</p>}<label className="label" htmlFor="solver-text">문제 직접 입력 또는 사진에 내용 추가</label><textarea id="solver-text" value={text} onChange={e=>setText(e.target.value)} placeholder="풀이가 필요한 문제나 보충 설명을 입력하세요"/></div><div className="card"><h2>풀이 설정</h2><div className="field"><label htmlFor="solver-grade">학년</label><select id="solver-grade" value={grade} onChange={e=>setGrade(e.target.value)}>{['초4','초5','초6','중1','중2','중3','고1','고2','고3'].map(x=><option key={x}>{x}</option>)}</select></div><div className="field"><span className="label">도움 방식</span><div className="row"><button className={'choice '+(!hintOnly?'on':'')} aria-pressed={!hintOnly} onClick={()=>{setHintOnly(false);setLadder(false)}}>단계별 풀이</button><button className={'choice '+(hintOnly&&ladder?'on':'')} aria-pressed={hintOnly&&ladder} onClick={()=>{setHintOnly(true);setLadder(true)}}>힌트 한 단계씩</button><button className={'choice '+(hintOnly&&!ladder?'on':'')} aria-pressed={hintOnly&&!ladder} onClick={()=>{setHintOnly(true);setLadder(false)}}>힌트 모아 보기</button></div>{hintOnly&&ladder&&<p className="muted">힌트를 하나씩 열어 스스로 풀어 보고, 막히면 풀이 전체를 볼 수 있어요.</p>}</div>{!hintOnly&&<div className="field"><span className="label">풀이 길이 (사진 풀이)</span><div className="row"><button className={'choice '+(brief?'on':'')} aria-pressed={brief} onClick={()=>setBrief(true)}>간단히 · 빠르게</button><button className={'choice '+(!brief?'on':'')} aria-pressed={!brief} onClick={()=>setBrief(false)}>자세히</button></div><p className="muted">{brief?'핵심 풀이만 보여 줘서 한 페이지도 빨리 끝나요.':'모든 풀이 단계를 자세히 설명해 시간이 더 걸려요.'}</p></div>}</div><button className="primary full" disabled={processing} onClick={()=>{setCropShot(null);start()}}>{images.length>1?'사진 '+images.length+'장 한 번에 풀이 요청':images.length?'사진 속 문제 풀이 요청':'입력한 문제 풀이 요청'}</button></>}
 {step==='result'&&result&&<>{(()=>{const ladderHints=resultLadder?(typeof result.response==='string'?parseLadderHints(result.response):result.is_valid===false?null:structuredHints(result)):null;if(ladderHints&&ladderHints.length>=2)return <HintLadder key={resultId} hints={ladderHints} problem={typeof result.problem==='string'?result.problem:''} images={images} busy={!!busy} onFull={showFull} full={full?(full.kind==='photo'?<PhotoResponse result={full.data} images={[]}/>:<Solution solution={full.data} hintOnly={false} hideProblem/>):null}/>;return typeof result.response==='string'?<PhotoResponse result={{...result,response:parseUnreadable(result.response).text}} images={cropShot?[cropShot]:images} hint={resultHint}/>:<Solution solution={result} hintOnly={resultHint}/>})()}{zoom&&<ZoomCard zoom={zoom}/>}{typeof result.response==='string'&&!resultLadder&&!resultHint&&images.length>0&&<div className="card retry-card"><h2>답이 이상하거나 못 읽었나요?</h2><p className="muted">문제 하나만 크게 잘라 풀거나, 다른 AI로 다시 풀어 볼 수 있어요.</p><div className="row"><button className="secondary" disabled={!!busy||cropBusy} onClick={()=>setCropFor(0)}>문제 영역 골라서 풀기</button><button className="secondary" disabled={!!busy} onClick={retryAlt}>다른 AI로 다시 풀기</button></div></div>}<button className="secondary full" onClick={()=>{zoomSeq.current++;zoomReq.current?.abort();setZoom(null);setStep('input');setResult(null);setCropShot(null)}}>문제 수정하기</button></>}
 {cropFor!==null&&images[cropFor]&&<CropDialog image={images[cropFor]} multi={images.length>1} grade={grade} onGrade={setGrade} onCancel={()=>setCropFor(null)} onConfirm={(rect,enh)=>images.length>1?applyCrop(cropFor,rect,enh):solveCrop(cropFor,rect,enh)} onFull={()=>{if(images.length>1){resetFull(cropFor);return}setCropFor(null);setCropShot(null);start()}}/>}
 </></main>
}



