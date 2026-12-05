'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { splitSolutions } from './lib/steps';

const clamp = v => Math.max(0, Math.min(1, v));

// 문제 영역 고르기: 사진에서 문제의 왼쪽 위와 오른쪽 아래 모서리를 눌러 사각형을 만든다(스크롤과 겹치지 않게 드래그 대신 두 번 누르기).
export function CropDialog({ image, onCancel, onConfirm }) {
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  const [enhance, setEnhance] = useState(true);
  const box = useRef(null);
  const rect = a && b ? { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) } : null;
  const ready = !!rect && rect.w > 0.05 && rect.h > 0.03;
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onCancel]);
  const tap = e => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    const p = { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
    if (!a || (a && b)) { setA(p); setB(null); } else setB(p);
  };
  const preset = (y0, y1) => { setA({ x: 0, y: y0 }); setB({ x: 1, y: y1 }); };
  return <div className="crop-overlay" role="dialog" aria-modal="true" aria-label="문제 영역 선택">
    <div className="crop-panel">
      <div className="crop-head"><b>풀 문제 영역을 골라 주세요</b><button className="secondary" onClick={onCancel}>닫기</button></div>
      <p className="muted crop-guide">{!a ? '① 문제의 왼쪽 위 모서리를 한 번 눌러 주세요.' : !b ? '② 문제의 오른쪽 아래 모서리를 눌러 주세요.' : ready ? '영역을 정했어요. 다시 누르면 처음부터 고를 수 있어요.' : '영역이 너무 작아요. 다시 눌러 주세요.'}</p>
      <div className="crop-scroll">
        <div className="crop-box" ref={box} onClick={tap}>
          <img src={image.preview} alt="문제를 고를 사진" draggable={false} />
          {rect&&<div className="crop-rect" style={{ left: (rect.x * 100) + '%', top: (rect.y * 100) + '%', width: (rect.w * 100) + '%', height: (rect.h * 100) + '%' }} />}
          {a&&!b&&<div className="crop-dot" style={{ left: (a.x * 100) + '%', top: (a.y * 100) + '%' }} />}
        </div>
      </div>
      <div className="crop-bar">
        <div className="row crop-presets">
          <button className="choice" onClick={() => preset(0, 0.5)}>위쪽 절반</button>
          <button className="choice" onClick={() => preset(0.25, 0.75)}>가운데</button>
          <button className="choice" onClick={() => preset(0.5, 1)}>아래쪽 절반</button>
          <button className="choice" onClick={() => preset(0, 1)}>전체</button>
        </div>
        <label className="crop-enh"><input type="checkbox" checked={enhance} onChange={e => setEnhance(e.target.checked)} /> 스캔처럼 선명하게 보정(그림자 제거)</label>
        <button className="primary full" disabled={!ready} onClick={() => onConfirm(rect, enhance)}>이 영역만 풀기</button>
      </div>
    </div>
  </div>;
}

// 풀이를 한 단계씩 나타나게 보여 준다(문제별 탭, 이전·다음, 자동 재생).
export function StepViewer({ text }) {
  const sections = useMemo(() => splitSolutions(text), [text]);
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
    <ol className="sv-list">{cur.steps.slice(0, shown).map((s, i) => <li key={sec + ':' + i} className={'sv-step sv-' + s.kind + (i === shown - 1 ? ' sv-new' : '')}><span className="sv-no">{s.kind === 'answer' ? '답' : s.kind === 'figure' ? '그림' : i + 1}</span><span className="sv-text">{s.text}</span></li>)}</ol>
    <div className="row sv-ctl">
      <button className="secondary" disabled={shown <= 1} onClick={() => { setAuto(false); setShown(n => Math.max(1, n - 1)); }}>이전</button>
      <button className="primary" disabled={done} onClick={() => { setAuto(false); setShown(n => Math.min(total, n + 1)); }}>다음 단계</button>
      <button className="secondary" onClick={() => { if (done) setShown(1); setAuto(a => !a); }}>{auto ? '멈춤' : '자동 재생'}</button>
      <button className="secondary" disabled={done} onClick={() => { setAuto(false); setShown(total); }}>모두 보기</button>
    </div>
  </div>;
}
