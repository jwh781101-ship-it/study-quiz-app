'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { highlightParts, splitSolutions } from './lib/steps';

const clamp = v => Math.max(0, Math.min(1, v));

// 풀이 글의 식·숫자·보기 번호·결론 말에 색을 입힌다(글자만 React로 그려 HTML은 실행하지 않는다).
export function Highlight({ text }) {
  const parts = useMemo(() => highlightParts(text), [text]);
  return <>{parts.map((p, i) => p.k ? <span key={i} className={'hl hl-' + p.k}>{p.t}</span> : <span key={i}>{p.t}</span>)}</>;
}

// 문제 영역 고르기: 사진 위에서 손가락(마우스)으로 드래그해 네모를 그린다. 사진은 화면 안에 다 들어오게 맞춘다.
export function CropDialog({ image, multi = false, grade, onGrade, onCancel, onConfirm, onFull }) {
  const [rect, setRect] = useState(null);
  const [start, setStart] = useState(null);
  const [full, setFull] = useState(false);
  const [enhance, setEnhance] = useState(true);
  const box = useRef(null);
  const ready = !full && !!rect && !start && rect.w > 0.05 && rect.h > 0.03;
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onCancel]);
  const point = e => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const down = e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = point(e);
    if (!p) return;
    try { box.current.setPointerCapture(e.pointerId); } catch {}
    setFull(false);
    setStart(p);
    setRect({ x: p.x, y: p.y, w: 0, h: 0 });
  };
  const move = e => {
    if (!start) return;
    const p = point(e);
    if (!p) return;
    setRect({ x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) });
  };
  const up = e => {
    if (!start) return;
    setStart(null);
    try { box.current.releasePointerCapture(e.pointerId); } catch {}
  };
  const shown = full ? null : rect;
  const guide = full ? (multi ? '이 사진은 통째로 풀어요. 아래 버튼으로 정해 주세요.' : '사진 속 문제를 모두 풀어요. 아래 버튼을 눌러 주세요.') : start ? '손을 떼면 영역이 정해져요.' : !rect ? '풀 문제를 손가락으로 드래그해 네모로 감싸 주세요.' : ready ? '영역을 정했어요. 다시 드래그하면 새로 지정해요.' : '영역이 너무 작아요. 다시 드래그해 주세요.';
  return <div className="crop-overlay" role="dialog" aria-modal="true" aria-label="문제 영역 선택">
    <div className="crop-panel">
      <div className="crop-head"><b>{multi ? '이 사진을 어떻게 풀까요?' : '어떻게 풀까요?'}</b><button className="secondary" onClick={onCancel}>닫기</button></div>
      <p className="muted crop-guide" role="status">{guide}</p>
      <div className="crop-scroll">
        <div className="crop-box" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={e => e.preventDefault()}>
          <img src={image.origPreview || image.preview} alt="문제를 고를 사진" draggable={false} />
          {shown&&shown.w>0&&shown.h>0&&<div className="crop-rect" style={{ left: (shown.x * 100) + '%', top: (shown.y * 100) + '%', width: (shown.w * 100) + '%', height: (shown.h * 100) + '%' }} />}
        </div>
      </div>
      <div className="crop-bar">
        <div className="row crop-presets">
          <button className={'choice ' + (!full ? 'on' : '')} aria-pressed={!full} onClick={() => { setFull(false); setRect(null); setStart(null); }}>영역 지정</button>
          <button className={'choice ' + (full ? 'on' : '')} aria-pressed={full} onClick={() => { setFull(true); setRect(null); setStart(null); }}>전체 풀이</button>
        </div>
        {onGrade&&!multi&&<label className="crop-enh">학년 <select value={grade} onChange={e => onGrade(e.target.value)}>{['초4','초5','초6','중1','중2','중3','고1','고2','고3'].map(x => <option key={x}>{x}</option>)}</select></label>}
        {!full&&<label className="crop-enh"><input type="checkbox" checked={enhance} onChange={e => setEnhance(e.target.checked)} /> 스캔처럼 선명하게 보정(그림자 제거)</label>}
        {full
          ? <button className="primary full" onClick={onFull}>{multi ? '전체 풀이로 정하기' : '전체 풀이 시작'}</button>
          : <button className="primary full" disabled={!ready} onClick={() => onConfirm(rect, enhance)}>{multi ? '이 영역으로 정하기' : '이 영역만 풀기'}</button>}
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
