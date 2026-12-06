'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { highlightParts, splitSolutions } from './lib/steps';
import { aiRequest } from './lib/client';
import { detectBlocks, imageSourceBlob, thumbForLocate } from './lib/photo-tools';

const clamp = v => Math.max(0, Math.min(1, v));

// 풀이 글의 식·숫자·보기 번호·결론 말에 색을 입힌다(글자만 React로 그려 HTML은 실행하지 않는다).
export function Highlight({ text }) {
  const parts = useMemo(() => highlightParts(text), [text]);
  return <>{parts.map((p, i) => p.k ? <span key={i} className={'hl hl-' + p.k}>{p.t}</span> : <span key={i}>{p.t}</span>)}</>;
}

// 문제 영역 고르기: 사진 위에서 드래그해 네모를 그리고, 그린 뒤에는 빨간 박스를 끌어 옮기거나 모서리를 끌어 크기를 바꾼다.
// 서버가 찾아 준 문제 번호별 영역은 파란 점선으로 보여 주며, 번호 버튼이나 사진 속 문제를 한 번 누르면 그 영역이 바로 선택된다.
const LOCATE_CACHE = new Map();   // AI가 찾아 준 문제 번호별 영역
const LOCAL_CACHE = new Map();    // 폰 안에서 바로 찾은 영역
const cacheKey = img => { const b = img.origBase64 || img.base64 || ''; return b.length + ':' + b.slice(200, 260); };
const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const HANDLE_PX = 24;

export function CropDialog({ image, multi = false, grade, onGrade, onCancel, onConfirm, onFull }) {
  const [rect, setRect] = useState(null);
  const [mode, setMode] = useState('auto');
  const full = mode === 'full';
  const [enhance, setEnhance] = useState(true);
  const [found, setFound] = useState(null);   // 폰 안에서 바로 찾은 영역
  const [ai, setAi] = useState(null);         // AI가 찾은 번호별 영역
  const [tick, setTick] = useState(0);
  const [aiOn, setAiOn] = useState(false);   // 사용자가 눌렀을 때만 AI에게 영역을 묻는다
  const [picked, setPicked] = useState('');
  const [picks, setPicks] = useState([]);       // 여러 구역을 고른 경우: [{ label, rect }]
  const [dragging, setDragging] = useState(false);
  const box = useRef(null);
  const drag = useRef(null);
  const imgRef = useRef(image);
  imgRef.current = image;
  const key = cacheKey(image);
  const multiPick = picks.length >= 2;
  const ready = !full && !dragging && (multiPick || (!!rect && rect.w > 0.05 && rect.h > 0.03));
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onCancel]);
  // 폰 안에서 바로 찾은 영역: AI 없이 사진을 올리면 바로 계산해 보여 준다(무료).
  useEffect(() => {
    const cached = LOCAL_CACHE.get(key);
    if (cached) { setFound(cached); return undefined; }
    const im = imgRef.current;
    const blob = imageSourceBlob({ source: im.origSource || im.source, preview: im.origPreview || im.preview });
    if (!blob) return undefined;
    let live = true;
    detectBlocks(blob).then(list => { LOCAL_CACHE.set(key, list); if (live) setFound(list); }).catch(() => {});
    return () => { live = false; };
  }, [key]);
  // AI 영역 찾기: 사용자가 'AI로 더 정확히 찾기'를 눌렀을 때만 부른다(작은 사진으로 보내고 하루 한도의 1/4회를 쓴다). 한 번 찾은 사진은 다시 부르지 않는다.
  useEffect(() => {
    const cached = LOCATE_CACHE.get(key);
    if (cached) { setAi(cached); return undefined; }
    if (!aiOn) { setAi(null); return undefined; }
    const im = imgRef.current;
    const blob = imageSourceBlob({ source: im.origSource || im.source, preview: im.origPreview || im.preview });
    if (!blob) { setAi('error'); return undefined; }
    const ctrl = new AbortController();
    setAi('loading');
    thumbForLocate(blob)
      .then(thumb => aiRequest({ operation: 'locate', images: [thumb] }, ctrl.signal))
      .then(out => { const list = (Array.isArray(out?.problems) ? out.problems : []).map(p => ({ ...p, ai: true })); LOCATE_CACHE.set(key, list); setAi(list); })
      .catch(e => { if (e?.name !== 'AbortError') setAi('error'); });
    return () => ctrl.abort();
  }, [key, tick, aiOn]);
  const auto = mode === 'auto';
  const useAi = Array.isArray(ai) && ai.length > 0;
  // AI가 구역을 새로 찾아 목록이 바뀌면 이전 목록에서 고른 구역 선택은 마친다(하나만 고른 빨간 박스는 그대로 둔다).
  useEffect(() => { setPicks(cur => (cur.length ? [] : cur)); }, [useAi]);
  const base = useAi ? ai : (Array.isArray(found) ? found : []);
  const list = auto ? base : [];
  const isOn = p => picks.some(q => q.label === p.label);
  // 구역 버튼이나 사진 속 문제를 누르면 고른 것이 되고, 다시 누르면 해제된다. 하나만 고르면 빨간 박스로 조절할 수 있고, 둘 이상이면 여러 영역을 이어 한 번에 푼다.
  const selectProblem = (p, curRect = rect) => {
    if (isOn(p)) {
      const rest = picks.filter(q => q.label !== p.label);
      setPicks(rest);
      if (rest.length === 1) { setRect({ ...rest[0].rect }); setPicked(rest[0].label); }
      else if (rest.length === 0) { setRect(null); setPicked(''); }
      return;
    }
    const base = picks.length === 1 && curRect ? [{ ...picks[0], rect: { x: curRect.x, y: curRect.y, w: curRect.w, h: curRect.h } }] : picks;
    const next = [...base, { label: p.label, rect: { x: p.x, y: p.y, w: p.w, h: p.h } }];
    setPicks(next);
    if (next.length === 1) { setRect({ ...next[0].rect }); setPicked(p.label); } else { setRect(null); setPicked(''); }
  };
  const orderedRects = list.filter(isOn).map(p => picks.find(q => q.label === p.label).rect);
  const pickAt = pt => {
    let best = null;
    for (const p of list) {
      if (pt.x >= p.x && pt.x <= p.x + p.w && pt.y >= p.y && pt.y <= p.y + p.h && (!best || p.w * p.h < best.w * best.h)) best = p;
    }
    return best;
  };
  const down = e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    const p = { x: cl((e.clientX - r.left) / r.width, 0, 1), y: cl((e.clientY - r.top) / r.height, 0, 1) };
    try { box.current.setPointerCapture(e.pointerId); } catch {}
    const d = { start: { x: e.clientX, y: e.clientY }, moved: false, p0: p };
    if (rect && !full) {
      const corners = [[rect.x, rect.y], [rect.x + rect.w, rect.y], [rect.x, rect.y + rect.h], [rect.x + rect.w, rect.y + rect.h]];
      const hit = corners.findIndex(([cx, cy]) => Math.hypot((cx - p.x) * r.width, (cy - p.y) * r.height) <= HANDLE_PX);
      if (hit >= 0) { const o = corners[3 - hit]; d.mode = 'resize'; d.anchor = { x: o[0], y: o[1] }; }
      else if (p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h) { d.mode = 'move'; d.off = { x: p.x - rect.x, y: p.y - rect.y }; }
    }
    if (!d.mode) { d.mode = 'draw'; d.prev = rect; if (mode === 'full') setMode('manual'); setRect({ x: p.x, y: p.y, w: 0, h: 0 }); }
    drag.current = d;
    setDragging(true);
  };
  const move = e => {
    const d = drag.current;
    if (!d) return;
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    const p = { x: cl((e.clientX - r.left) / r.width, 0, 1), y: cl((e.clientY - r.top) / r.height, 0, 1) };
    if (Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) > 6) d.moved = true;
    if (d.mode === 'draw') { setRect({ x: Math.min(d.p0.x, p.x), y: Math.min(d.p0.y, p.y), w: Math.abs(d.p0.x - p.x), h: Math.abs(d.p0.y - p.y) }); setPicked(''); if (d.moved) setPicks(cur => (cur.length ? [] : cur)); }
    else if (d.mode === 'resize') { setRect({ x: Math.min(d.anchor.x, p.x), y: Math.min(d.anchor.y, p.y), w: Math.abs(d.anchor.x - p.x), h: Math.abs(d.anchor.y - p.y) }); }
    else if (d.mode === 'move') setRect(cur => (cur ? { ...cur, x: cl(p.x - d.off.x, 0, 1 - cur.w), y: cl(p.y - d.off.y, 0, 1 - cur.h) } : cur));
  };
  const up = e => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setDragging(false);
    try { box.current.releasePointerCapture(e.pointerId); } catch {}
    // 드래그 없이 한 번만 눌렀다면: 눌린 곳의 인식된 문제를 고른다(없으면 이전 영역 유지).
    if (d.mode === 'draw' && !d.moved) {
      const hit = pickAt(d.p0);
      if (hit) selectProblem(hit, d.prev); else setRect(d.prev || null);
    }
  };
  const shown = full ? null : rect;
  const adjust = '빨간 박스를 끌어 옮기고 모서리를 끌어 크기를 바꿀 수 있어요.';
  const guide = full ? (multi ? '이 사진은 통째로 풀어요. 아래 버튼으로 정해 주세요.' : '사진 속 문제를 모두 풀어요. 아래 버튼을 눌러 주세요.')
    : dragging ? '손을 떼면 정해져요.'
    : multiPick ? picks.length + '개 영역을 골랐어요. 위에서부터 이어 한 번에 풀어요. 있는 구역을 다시 누르면 빠져요.'
    : ready ? (picked ? picked + (useAi ? '번' : '구역') + '을 골랐어요. 다른 구역을 더 누르면 여러 개를 한 번에 풀 수 있어요. ' : '영역을 정했어요. ') + adjust
    : rect ? '영역이 너무 작아요. 다시 드래그해 주세요.'
    : auto ? (ai === 'loading' ? 'AI가 더 정확히 찾고 있어요. 그동안 폰이 찾은 영역을 눌러 골라도 돼요.' : list.length ? '구역 버튼이나 사진 속 문제를 눌러 고르세요. 여러 개를 누른 뒤 한 번에 풀 수 있어요. 틀리면 수동 영역으로 그려도 돼요.' : found === null ? '폰이 문제를 찾고 있어요…' : '자동으로 찾지 못했어요. 수동 영역을 눌러 직접 그려 주세요.')
    : '풀 문제를 손가락으로 드래그해 네모로 감싸 주세요. 그린 뒤에는 ' + adjust;
  return <div className="crop-overlay" role="dialog" aria-modal="true" aria-label="문제 영역 선택">
    <div className="crop-panel">
      <div className="crop-head"><b>{multi ? '이 사진을 어떻게 풀까요?' : '어떻게 풀까요?'}</b><button className="secondary" onClick={onCancel}>닫기</button></div>
      <p className="muted crop-guide" role="status">{guide}</p>
      {auto && <div className="crop-chips" aria-label="자동으로 찾은 문제 영역">
        {ai === 'loading' && <span className="muted" role="status"><span className="crop-spin" aria-hidden="true" />AI가 문제를 찾고 있어요…</span>}
        {ai === 'error' && <><span className="muted">AI 인식을 못 해서 폰이 찾은 영역을 보여 드려요.</span><button className="choice crop-ai" onClick={() => setTick(n => n + 1)}>AI 다시 시도</button></>}
        {ai === null && <button className="choice crop-ai" onClick={() => setAiOn(true)}>AI로 더 정확히 찾기 (사용량 1/4회)</button>}
        {list.length > 0 && <span className="muted">{useAi ? 'AI 인식' : '폰 인식(무료)'}</span>}
        {list.map((p, i) => <button key={p.label + ':' + i} className={'choice ' + (isOn(p) && !full ? 'on' : '')} aria-pressed={isOn(p)} onClick={() => selectProblem(p)}>{useAi ? p.label + '번' : p.label + '구역'}</button>)}
      </div>}
      <div className="crop-scroll">
        <div className="crop-box" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={e => e.preventDefault()}>
          <img src={image.origPreview || image.preview} alt="문제를 고를 사진" draggable={false} />
          {list.map((p, i) => <div key={'h' + i} className={'crop-hint ' + (isOn(p) ? 'on' : '')} style={{ left: (p.x * 100) + '%', top: (p.y * 100) + '%', width: (p.w * 100) + '%', height: (p.h * 100) + '%' }}><i>{p.label}</i></div>)}
          {multiPick && !full && picks.map(q => <div key={'m' + q.label} className="crop-rect crop-multi" style={{ left: (q.rect.x * 100) + '%', top: (q.rect.y * 100) + '%', width: (q.rect.w * 100) + '%', height: (q.rect.h * 100) + '%' }} />)}
          {shown && shown.w > 0 && shown.h > 0 && <div className="crop-rect" style={{ left: (shown.x * 100) + '%', top: (shown.y * 100) + '%', width: (shown.w * 100) + '%', height: (shown.h * 100) + '%' }} />}
          {shown && !dragging && ready && [[shown.x, shown.y], [shown.x + shown.w, shown.y], [shown.x, shown.y + shown.h], [shown.x + shown.w, shown.y + shown.h]].map(([hx, hy], i) => <div key={'c' + i} className="crop-handle" style={{ left: (hx * 100) + '%', top: (hy * 100) + '%' }} />)}
        </div>
      </div>
      <div className="crop-bar">
        <div className="row crop-presets">
          <button className={'choice ' + (mode === 'auto' ? 'on' : '')} aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>자동 영역</button>
          <button className={'choice ' + (mode === 'manual' ? 'on' : '')} aria-pressed={mode === 'manual'} onClick={() => { setMode('manual'); setPicks([]); }}>수동 영역</button>
          <button className={'choice ' + (mode === 'full' ? 'on' : '')} aria-pressed={mode === 'full'} onClick={() => { setMode('full'); setRect(null); setPicked(''); setPicks([]); }}>전체 풀이</button>
        </div>
        {onGrade&&!multi&&<label className="crop-enh">학년 <select value={grade} onChange={e => onGrade(e.target.value)}>{['초4','초5','초6','중1','중2','중3','고1','고2','고3'].map(x => <option key={x}>{x}</option>)}</select></label>}
        {!full&&<label className="crop-enh"><input type="checkbox" checked={enhance} onChange={e => setEnhance(e.target.checked)} /> 스캔처럼 선명하게 보정(그림자 제거)</label>}
        {full
          ? <button className="primary full" onClick={onFull}>{multi ? '전체 풀이로 정하기' : '전체 풀이 시작'}</button>
          : <button className="primary full" disabled={!ready} onClick={() => onConfirm(multiPick ? orderedRects : rect, enhance)}>{multiPick ? (multi ? picks.length + '개 영역으로 정하기' : '선택한 ' + picks.length + '개 영역 풀기') : (multi ? '이 영역으로 정하기' : '이 영역만 풀기')}</button>}
      </div>
    </div>
  </div>;
}

// 풀이를 한 단계씩 나타나게 보여 준다(문제별 탭, 이전·다음, 자동 재생). sections를 직접 주면 글 나누기를 건너뛴다.
export function StepViewer({ text, sections: given }) {
  const sections = useMemo(() => given || splitSolutions(text), [text, given]);
  const [sec, setSec] = useState(0);
  const [shown, setShown] = useState(1);
  const [auto, setAuto] = useState(false);
  const cur = sections[Math.min(sec, sections.length - 1)];
  const total = cur ? cur.steps.length : 0;
  useEffect(() => { setShown(1); setAuto(false); }, [sec, text]);
  useEffect(() => {
    if (!auto) return undefined;
    const timer = setInterval(() => setShown(n => { if (n >= total) { setAuto(false); return n; } return n + 1; }), 2600);
    return () => clearInterval(timer);
  }, [auto, total]);
  if (!cur) return <p className="muted">단계로 나눌 풀이가 없어요. 전체 보기를 눌러 주세요.</p>;
  const done = shown >= total;
  return <div className="sv" aria-label="단계별 풀이">
    {sections.length > 1 && <div className="sv-tabs" role="tablist">{sections.map((s, i) => <button key={s.label + i} role="tab" aria-selected={i === sec} className={'sv-tab ' + (i === sec ? 'on' : '')} onClick={() => setSec(i)}>{s.label === '풀이' ? '풀이' : s.label + '번'}</button>)}</div>}
    <div className="sv-progress" aria-hidden="true"><i style={{ width: (shown / total * 100) + '%' }} /></div>
    <p className="muted" role="status">{shown} / {total} 단계</p>
    <ol className="sv-list">{cur.steps.slice(0, shown).map((s, i) => <li key={sec + ':' + i} className={'sv-step sv-' + s.kind + (i === shown - 1 ? ' sv-new' : '')}><span className="sv-no">{s.kind === 'answer' ? '답' : s.kind === 'figure' ? '그림' : i + 1}</span><span className="sv-text">{s.title&&<b>{s.title}<br /></b>}<Highlight text={s.text} /></span></li>)}</ol>
    <div className="row sv-ctl">
      <button className="secondary" disabled={shown <= 1} onClick={() => { setAuto(false); setShown(n => Math.max(1, n - 1)); }}>이전</button>
      <button className="primary" disabled={done} onClick={() => { setAuto(false); setShown(n => Math.min(total, n + 1)); }}>다음 단계</button>
      <button className="secondary" onClick={() => { if (done) setShown(1); setAuto(a => !a); }}>{auto ? '멈춤' : '자동 재생'}</button>
      <button className="secondary" disabled={done} onClick={() => { setAuto(false); setShown(total); }}>모두 보기</button>
    </div>
  </div>;
}
