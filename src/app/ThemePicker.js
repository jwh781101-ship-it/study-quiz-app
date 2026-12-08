'use client';
// 나의 공부 설정 안의 테마 고르기. 고르면 바로 적용되고 이 기기에 저장된다.
import { useEffect, useState } from 'react';
import { THEMES, readTheme, applyTheme, saveTheme } from './lib/theme';

export default function ThemePicker({ onMessage }) {
  const [current, setCurrent] = useState('default');
  useEffect(() => { setCurrent(readTheme()); }, []);
  const pick = id => {
    applyTheme(id);
    setCurrent(id);
    if (!saveTheme(id) && onMessage) onMessage('테마를 이 기기에 저장하지 못했어요. 지금 화면에서만 바뀌어요.');
  };
  return <div className="theme-grid" role="radiogroup" aria-label="화면 테마">
    {THEMES.map(t => <button key={t.id} type="button" role="radio" aria-checked={current === t.id} className={'theme-opt' + (current === t.id ? ' on' : '')} onClick={() => pick(t.id)}>
      <span className="theme-swatch" aria-hidden="true" style={{ '--s0': t.swatch[0], '--s1': t.swatch[1], '--s2': t.swatch[2] }}><i /><i /></span>
      <b>{t.name}</b>
      <small>{t.desc}</small>
      {current === t.id && <span className="theme-check">사용 중</span>}
    </button>)}
  </div>;
}
