'use client';
import { useRef, useState, useEffect } from 'react';

const SOUNDS = [
  { id:'rain', label:'빗소리', src:'/sounds/rain.mp3' },
  { id:'cafe', label:'카페소음', src:'/sounds/cafe.mp3' },
  { id:'waterfall', label:'폭포소리', src:'/sounds/waterfall.mp3' },
  { id:'fire', label:'장작소리', src:'/sounds/fire.mp3' },
];

export default function SoundPlayer() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [current, setCurrent] = useState('rain');
  const [volume, setVolume] = useState(50);
  const audioRef = useRef(null);
  const revision = useRef(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const stopAudio = () => {
    revision.current += 1;
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.removeAttribute('src'); audioRef.current.load(); audioRef.current = null; }
  };
  useEffect(() => () => { stopAudio(); }, []);

  const playSound = async (src, vol) => {
    stopAudio();
    const id = revision.current;
    const audio = new Audio(src);
    audio.loop = true; audio.volume = vol / 100; audioRef.current = audio;
    setIsPlaying(false); setPending(true); setError('');
    audio.onerror = () => {
      if (revision.current !== id) return;
      revision.current += 1; audio.pause(); audioRef.current = null;
      setIsPlaying(false); setPending(false); setError('소리를 재생하지 못했어요. 파일이나 브라우저 설정을 확인해주세요.');
    };
    try {
      await audio.play();
      if (revision.current === id) { setIsPlaying(true); setPending(false); }
    } catch(e) {
      if (revision.current === id) { setIsPlaying(false); setPending(false); setError('소리를 재생하지 못했어요. 다시 시도해주세요.'); }
    }
  };

  const togglePlay = () => {
    if (isPlaying || pending) { stopAudio(); setIsPlaying(false); setPending(false); setError(''); }
    else { const sound = SOUNDS.find(s => s.id === current); playSound(sound.src, volume); }
  };

  const selectSound = (id) => {
    setCurrent(id);
    if (isPlaying || pending) { const sound = SOUNDS.find(s => s.id === id); playSound(sound.src, volume); }
    else setError('');
  };

  const handleVolume = (val) => {
    setVolume(val);
    if (audioRef.current) audioRef.current.volume = val / 100;
  };

  return (
    <div className="snd">
      <div className="snd-chips" role="group" aria-label="소리 선택">
        {SOUNDS.map(s => (
          <button key={s.id} type="button" className={'snd-chip' + (current === s.id ? ' on' : '')} aria-pressed={current === s.id} onClick={() => selectSound(s.id)}>{s.label}</button>
        ))}
      </div>
      <div className="snd-row">
        <button type="button" className="snd-play" onClick={togglePlay} aria-label={isPlaying || pending ? '사운드 정지' : '사운드 재생'}>
          {isPlaying
            ? <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
            : <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="5,3 19,12 5,21"/></svg>}
        </button>
        <input type="range" className="snd-range" aria-label="집중 사운드 음량" min={0} max={100} value={volume} onChange={e => handleVolume(Number(e.target.value))} />
        <span className={'snd-state' + (isPlaying ? ' on' : '')}>{pending ? '재생 준비 중' : isPlaying ? '재생 중' : '정지'}</span>
      </div>
      {error && <p role="alert" className="snd-error">{error}</p>}
    </div>
  );
}