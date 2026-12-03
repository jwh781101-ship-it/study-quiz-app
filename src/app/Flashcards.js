'use client';
import { useState, useEffect, useRef } from 'react';
import { readStored, writeStored } from './lib/client';
import { queueStudyPush } from './lib/study-sync-client';
import { dateKey, daysBetween, dueLabel } from './lib/review';
import { DECK_KEY, MAX_CARDS, WRONG_DECK_ID, addCards, allCards, dueCards, deckSummary, makeDeck, newId, normalizeDecks, reviewCard, upsertDeck, wrongNotesToCards } from './lib/flashcards';

// 카드 한 장씩 넘기며 외우고, 외웠는지에 따라 다음 복습 일정을 정한다.
function StudySession({ deck, cards, onGrade, onClose }) {
  const [queue, setQueue] = useState(() => cards.map(card => ({ id: card.id, retry: false })));
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState({});
  const byId = Object.fromEntries(deck.cards.map(card => [card.id, card]));
  const entry = queue[pos];
  const card = entry ? byId[entry.id] : null;
  const done = pos >= queue.length || !card;

  const answer = correct => {
    if (!entry.retry) {
      setKnown(prev => ({ ...prev, [entry.id]: correct }));
      onGrade(deck.id, entry.id, correct);
      if (!correct) setQueue(prev => [...prev, { id: entry.id, retry: true }]);
    }
    setPos(pos + 1);
    setFlipped(false);
  };

  if (done) {
    const results = cards.map(item => known[item.id]).filter(value => value !== undefined);
    const right = results.filter(Boolean).length;
    const info = deckSummary(deck, dateKey());
    const nextLabel = info.due > 0 ? '아직 복습할 카드가 ' + info.due + '장 남아 있어요.' : info.nextDue ? '다음 복습은 ' + (daysBetween(dateKey(), info.nextDue) <= 1 ? '내일' : daysBetween(dateKey(), info.nextDue) + '일 뒤') + '에 나와요.' : '';
    return (
      <div className="rv-card rv-done fade-up" role="status">
        <h2>카드 복습을 마쳤어요</h2>
        <p className="rv-big">{results.length}장 중 {right}장 외웠어요</p>
        <p className="rv-sub">{right === results.length ? '모두 외웠어요. 일정에 맞춰 다시 나오니 잊기 전에 복습할 수 있어요.' : '헷갈린 카드는 내일 다시 나와요.'}</p>
        {nextLabel && <p className="rv-sub">{nextLabel}</p>}
        <div className="rv-actions">
          {info.due > 0 && <button className="primary" onClick={() => onClose(true)}>이어서 외우기</button>}
          <button className="secondary" onClick={() => onClose(false)}>카드 목록으로</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fade-up">
      <div className="rv-progress" role="progressbar" aria-label="카드 진행" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={pos}><div style={{ width: (pos / queue.length * 100) + '%' }} /></div>
      <p className="rv-meta">{pos + 1} / {queue.length}{entry.retry ? ' · 헷갈린 카드 다시 보기' : ''} · {deck.title}</p>
      <button type="button" className={'fc-face' + (flipped ? ' back' : '')} aria-live="polite" onClick={() => setFlipped(value => !value)}>
        <span className="fc-side">{flipped ? '뒷면 · 정답' : '앞면 · 질문'}</span>
        <span className="fc-text">{flipped ? card.back.split('\n\n')[0] : card.front}</span>
        {flipped && card.back.includes('\n\n') && <span className="fc-expl">{card.back.split('\n\n').slice(1).join('\n\n')}</span>}
        <span className="fc-hint">{flipped ? '눌러서 질문 다시 보기' : '눌러서 정답 보기'}</span>
      </button>
      {flipped ? (
        <div className="rv-actions fc-actions">
          <button className="secondary" onClick={() => answer(false)}>헷갈려요</button>
          <button className="primary" onClick={() => answer(true)}>외웠어요</button>
        </div>
      ) : (
        <button className="primary full fc-reveal" onClick={() => setFlipped(true)}>정답 보기</button>
      )}
    </div>
  );
}

export default function Flashcards({ onBack, openDeckId = '', onOpened, onMakeCards }) {
  const [decks, setDecks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState('list');
  const [deckId, setDeckId] = useState('');
  const [session, setSession] = useState(null);
  const [message, setMessage] = useState('');
  const [warning, setWarning] = useState('');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const ref = useRef([]);

  useEffect(() => {
    const list = normalizeDecks(readStored(DECK_KEY, []));
    ref.current = list;
    setDecks(list);
    setLoaded(true);
    if (openDeckId && list.some(deck => deck.id === openDeckId)) {
      setDeckId(openDeckId);
      setView('created');
      if (onOpened) onOpened();
    }
  }, []);

  const today = dateKey();
  const deck = decks.find(entry => entry.id === deckId) || null;
  const totalDue = decks.reduce((sum, entry) => sum + deckSummary(entry, today).due, 0);

  const save = next => {
    if (!writeStored(DECK_KEY, next)) { setWarning('카드를 저장하지 못했어요. 기기 저장 공간을 확인해 주세요.'); return false; }
    ref.current = next;
    setDecks(next);
    setWarning('');
    queueStudyPush();
    return true;
  };

  const grade = (id, cardId, correct) => {
    const current = ref.current.find(entry => entry.id === id);
    if (!current) return;
    save(upsertDeck(ref.current, reviewCard(current, cardId, correct, dateKey())));
  };

  const startStudy = (target, all = false) => {
    const cards = all ? allCards(target, 30) : dueCards(target, dateKey(), 20);
    if (!cards.length) { setMessage('지금 복습할 카드가 없어요. 전체 카드 훑어보기로 한 번 더 볼 수 있어요.'); return; }
    setMessage('');
    setDeckId(target.id);
    setSession({ deckId: target.id, ids: cards.map(card => card.id), key: Date.now() });
    setView('study');
  };

  const closeStudy = again => {
    const target = ref.current.find(entry => entry.id === deckId);
    setSession(null);
    setView('list');
    if (again && target) startStudy(target);
  };

  const removeDeck = target => {
    if (!confirm('"' + target.title + '" 카드 묶음을 삭제할까요?')) return;
    if (save(ref.current.filter(entry => entry.id !== target.id))) { if (deckId === target.id) setDeckId(''); setMessage('카드 묶음을 삭제했어요.'); }
  };

  const removeCard = (target, cardId) => {
    save(upsertDeck(ref.current, { ...target, cards: target.cards.filter(card => card.id !== cardId) }));
  };

  const addManual = target => {
    const trimmedFront = front.trim();
    const trimmedBack = back.trim();
    if (!trimmedFront || !trimmedBack) { setMessage('앞면과 뒷면을 모두 입력해 주세요.'); return; }
    if (target.cards.length >= MAX_CARDS) { setMessage('한 묶음에는 카드를 ' + MAX_CARDS + '장까지 넣을 수 있어요.'); return; }
    const result = addCards(target, [{ front: trimmedFront, back: trimmedBack }]);
    if (!result.added) { setMessage('같은 카드가 이미 있어요.'); return; }
    if (save(upsertDeck(ref.current, result.deck))) { setFront(''); setBack(''); setMessage('카드를 추가했어요.'); }
  };

  const fromWrongNotes = () => {
    let notes = [];
    try { const parsed = JSON.parse(localStorage.getItem('wrongNote') || '[]'); notes = Array.isArray(parsed) ? parsed : []; } catch { notes = []; }
    const cards = wrongNotesToCards(notes);
    if (!cards.length) { setMessage('카드로 만들 오답이 아직 없어요. 문제를 풀고 채점하면 틀린 문제가 생겨요.'); return; }
    const existing = ref.current.find(entry => entry.id === WRONG_DECK_ID) || makeDeck({ id: WRONG_DECK_ID, title: '오답 카드', subject: '오답', cards: [] });
    const result = addCards(existing, cards);
    if (!result.added) { setMessage('이미 모든 오답이 카드로 들어 있어요.'); return; }
    if (save(upsertDeck(ref.current, result.deck))) setMessage('오답 ' + result.added + '개를 카드로 추가했어요.');
  };

  const newManualDeck = () => {
    const title = '내 카드 ' + new Date().toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' });
    const created = makeDeck({ id: newId('d'), title, cards: [] });
    if (save(upsertDeck(ref.current, created))) { setDeckId(created.id); setView('manage'); setMessage(''); }
  };

  const heading = view === 'study' ? '카드 복습' : view === 'manage' ? (deck ? deck.title : '카드 관리') : view === 'created' ? '카드가 만들어졌어요' : '암기 카드';

  return (
    <main className="shell content fc-root">
      <div className="screenhead">
        <button className="back" aria-label="이전으로" onClick={() => { if (view === 'list') onBack(); else { setView('list'); setSession(null); setMessage(''); } }}>‹</button>
        <h1>{heading}</h1>
      </div>
      {warning && <div className="error" role="alert">{warning}</div>}
      {message && <div className="notice" role="status">{message}</div>}

      {view === 'study' && deck && session && (
        <StudySession key={session.key} deck={deck} cards={session.ids.map(id => deck.cards.find(card => card.id === id)).filter(Boolean)} onGrade={grade} onClose={closeStudy} />
      )}

      {view === 'created' && deck && (
        <div className="card fade-up">
          <h2>{deck.title}</h2>
          <p className="muted">카드 {deck.cards.length}장을 만들었어요. 질문을 보고 정답을 떠올린 뒤 눌러서 확인하세요. 외웠는지에 따라 복습 일정이 자동으로 잡혀요.</p>
          <div className="rv-actions">
            <button className="primary" onClick={() => startStudy(deck)}>지금 외우기</button>
            <button className="secondary" onClick={() => { setView('manage'); setMessage(''); }}>카드 훑어보기</button>
          </div>
        </div>
      )}

      {view === 'manage' && deck && (
        <>
          <div className="card">
            <h2>카드 추가</h2>
            <div className="field"><label htmlFor="fc-front">앞면 (질문)</label><textarea id="fc-front" value={front} onChange={e => setFront(e.target.value)} placeholder="예: 광합성에 필요한 요소" /></div>
            <div className="field"><label htmlFor="fc-back">뒷면 (정답)</label><textarea id="fc-back" value={back} onChange={e => setBack(e.target.value)} placeholder="예: 빛, 물, 이산화탄소" /></div>
            <button className="primary full" onClick={() => addManual(deck)}>카드 추가</button>
          </div>
          <div className="card">
            <h2>카드 {deck.cards.length}장</h2>
            {deck.cards.length === 0 && <p className="muted">아직 카드가 없어요.</p>}
            <ul className="fc-list">
              {deck.cards.map(card => (
                <li key={card.id}>
                  <div><b>{card.front}</b><span>{card.back}</span><em>{dueLabel(card, today)}</em></div>
                  <button className="fc-del" aria-label="카드 삭제" onClick={() => removeCard(deck, card.id)}>×</button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {view === 'list' && loaded && (
        <>
          <section className="rv-banner" aria-label="오늘의 카드 복습">
            <div>
              <b>{totalDue > 0 ? '오늘 복습할 카드 ' + totalDue + '장' : decks.length ? '오늘 복습을 모두 마쳤어요' : '아직 카드가 없어요'}</b>
              <span>{decks.length ? '외웠는지에 따라 복습 일정이 자동으로 잡혀요' : '사진이나 글에서 카드를 만들어 보세요'}</span>
            </div>
          </section>
          <div className="fc-tools">
            <button className="primary" onClick={onMakeCards}>사진·글로 카드 만들기</button>
            <button className="secondary" onClick={fromWrongNotes}>오답으로 카드 만들기</button>
            <button className="secondary" onClick={newManualDeck}>직접 만들기</button>
          </div>
          {decks.map(entry => {
            const info = deckSummary(entry, today);
            return (
              <section className="card fc-deck" key={entry.id} aria-label={entry.title}>
                <div className="fc-deck-head">
                  <div><h2>{entry.title}</h2><p className="muted">{[entry.subject, entry.grade].filter(Boolean).join(' · ') || '직접 만든 카드'}</p></div>
                  <button className="fc-del" aria-label={entry.title + ' 삭제'} onClick={() => removeDeck(entry)}>×</button>
                </div>
                <p className="fc-stats">카드 {info.total}장 · 오늘 복습 {info.due}장 · 마스터 {info.mastered}장</p>
                <div className="rv-actions">
                  <button className="primary" disabled={!info.total} onClick={() => startStudy(entry)}>{info.due > 0 ? '복습하기' : '오늘 복습 끝'}</button>
                  <button className="secondary" disabled={!info.total} onClick={() => startStudy(entry, true)}>전체 훑어보기</button>
                  <button className="secondary" onClick={() => { setDeckId(entry.id); setView('manage'); setMessage(''); }}>카드 관리</button>
                </div>
              </section>
            );
          })}
        </>
      )}
    </main>
  );
}
