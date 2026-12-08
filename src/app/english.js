'use client';
// 영어 학습: 미리 만들어 둔 정적 팩(public/english/*.json)만 읽는다. AI 호출 0회.
// 단어 640개 · 회화 80편 · 문법 80개 · 퀴즈는 브라우저에서 바로 만든다. 사용 횟수도 차감하지 않는다.
import { useState, useEffect } from "react";
import { scrollToProgress } from "./lib/progress-focus";
import { queueStudyPush } from "./lib/study-sync-client";
import UsageBadge from "./UsageBadge";
import { buildQuiz, dayIndex, grammarAnswerMatches, grammarAnswers, pickIndex, quizPool, situationAt } from "./lib/english-quiz";

const LEVELS = [
  { id:"low", label:"하", emoji:"🌱", desc:"초급", color:"#10b981", bg:"#ecfdf5" },
  { id:"mid", label:"중", emoji:"📚", desc:"중급", color:"#6366f1", bg:"#eef2ff" },
  { id:"high", label:"상", emoji:"🔥", desc:"고급", color:"#ef4444", bg:"#fef2f2" },
  { id:"top", label:"최상", emoji:"⚡", desc:"최고급", color:"#7c3aed", bg:"#f5f3ff" },
];

const TABS = [
  { id:"words", label:"📖", name:"단어" },
  { id:"talk", label:"💬", name:"회화" },
  { id:"grammar", label:"✏️", name:"문법" },
  { id:"quiz", label:"🎯", name:"퀴즈" },
  { id:"bookmarks", label:"⭐", name:"단어장" },
];

const PACK_URLS = { words:"/english/words.json", talks:"/english/talks.json", grammar:"/english/grammar.json" };
const packCache = new Map();
function loadPack(name) {
  if (packCache.has(name)) return packCache.get(name);
  const request = fetch(PACK_URLS[name], { cache:"force-cache" })
    .then(async response => {
      if (!response.ok) throw new Error("자료를 받지 못했어요.");
      const data = await response.json();
      const list = name === "words" ? data?.topics : name === "talks" ? data?.situations : data?.points;
      if (!Array.isArray(list) || list.length === 0) throw new Error("자료 형식이 올바르지 않아요.");
      return data;
    })
    .catch(error => { packCache.delete(name); throw error; });
  packCache.set(name, request);
  return request;
}

const CSS = `
  .eng-root, .eng-root * { box-sizing: border-box; }
  .eng-root { color:#1e2c25; line-height:1.6; overflow-wrap:anywhere; }
  .eng-root button, .eng-root input { font-family:inherit; }
  .eng-root button { min-height:44px; min-width:44px; }
  .eng-root button:focus-visible, .eng-root input:focus-visible { outline:3px solid #2c5a40 !important; outline-offset:3px; }
  .eng-root input { min-width:0; font-size:16px !important; }
  .eng-root p { line-height:1.65; }
  .eng-root .eng-toggle { border:0; background:transparent; color:#305945; cursor:pointer; font-weight:700; text-align:left; padding:8px 4px; }
  .eng-root .eng-tabs { scrollbar-width:thin; scrollbar-color:#8fc3a9 transparent; }
  .eng-root .card { background:#fff; border:1px solid #e2eae0; border-radius:18px; padding:20px; box-shadow:0 8px 24px rgba(30,44,37,0.05); margin-bottom:12px; }
  .eng-btn { border:none; border-radius:12px; cursor:pointer; font-family:inherit; transition:all 0.15s; }
  .eng-btn:active { transform:scale(0.97); }
  .eng-notice { display:flex; flex-direction:column; align-items:stretch; gap:10px; padding:14px 16px; border-radius:14px; margin-bottom:12px; font-size:13px; line-height:1.6; }
  .eng-notice .eng-notice-btn { align-self:flex-start; padding:9px 14px; font-size:13px; font-weight:800; border:0; border-radius:10px; background:#fff; color:inherit; box-shadow:inset 0 0 0 1px currentColor; }
  @media (max-width:420px) { .eng-root .card { padding:16px; } .eng-root .eng-levels { display:grid !important; grid-template-columns:repeat(2,minmax(0,1fr)); } .eng-root .eng-grammar-compare { flex-direction:column; } }
  @media (prefers-reduced-motion:reduce) { .eng-root *, .eng-root *::before, .eng-root *::after { animation-duration:0.01ms !important; animation-iteration-count:1 !important; transition-duration:0.01ms !important; } }
  @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
  @keyframes pop { 0%{transform:scale(0)} 60%{transform:scale(1.2)} 100%{transform:scale(1)} }
  @keyframes starFloat { 0%{opacity:1;transform:translateY(0) scale(1)} 100%{opacity:0;transform:translateY(-50px) scale(1.8)} }
  @keyframes talkBubble { from{opacity:0;transform:translateX(-10px)} to{opacity:1;transform:translateX(0)} }
  .fade-up { animation:fadeUp 0.3s ease both; }
  .talk-bubble { animation:talkBubble 0.3s ease both; }
`;

function SpeakButton({ text }) {
  const [speaking, setSpeaking] = useState(false);
  const speak = () => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US"; utterance.rate = 0.85;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };
  return (
    <button type="button" onClick={speak} aria-label={`영어 발음 듣기: ${text}`} className="eng-btn" style={{ width:32, height:32, background:speaking?"#dfecdc":"#f2f7ef", border:`1.5px solid ${speaking?"#2c5a40":"#c8dfc3"}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:15, flexShrink:0 }}>
      {speaking ? "🔊" : "🔈"}
    </button>
  );
}

function Notice({ tone = "info", title, children, actionLabel, onAction }) {
  const palette = tone === "error"
    ? { background:"#fef2f2", border:"1px solid #fecaca", color:"#b91c1c" }
    : tone === "warn"
      ? { background:"#fffbeb", border:"1px solid #fde68a", color:"#92400e" }
      : { background:"#eef4eb", border:"1px solid #cfe3cb", color:"#284a39" };
  return (
    <div className="eng-notice" role={tone === "error" ? "alert" : "status"} style={palette}>
      <div>
        {title && <b style={{ display:"block", marginBottom:2 }}>{title}</b>}
        <div>{children}</div>
      </div>
      {actionLabel && <button type="button" className="eng-notice-btn" onClick={onAction}>{actionLabel}</button>}
    </div>
  );
}

const sameWord = (a, b) => a && b && a.toLowerCase() === b.toLowerCase();

export default function EnglishLearning({ onBack }) {
  const [level, setLevel] = useState("mid");
  const [activeTab, setActiveTab] = useState("words");
  const [focusTick, setFocusTick] = useState(0);
  const [packs, setPacks] = useState({});
  const [loading, setLoading] = useState("");
  const [loadError, setLoadError] = useState("");

  // 오늘의 주제·상황·문법은 날짜로 고르고, 버튼으로 넘길 수 있다.
  const [topicIdx, setTopicIdx] = useState(null);
  const [situationIdx, setSituationIdx] = useState(null);
  const [grammarIdx, setGrammarIdx] = useState(null);

  // 단어
  const [expandedWord, setExpandedWord] = useState(-1);
  const [bookmarks, setBookmarks] = useState([]);
  const [bookmarkWarning, setBookmarkWarning] = useState("");
  const bookmarkReadable = useState({ current:true })[0];

  // 회화
  const [shownLines, setShownLines] = useState(1);

  // 문법
  const [fillAnswers, setFillAnswers] = useState({});
  const [fillChecked, setFillChecked] = useState(false);

  // 퀴즈
  const [quiz, setQuiz] = useState(null);
  const [quizAnswer, setQuizAnswer] = useState(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizTotal, setQuizTotal] = useState(0);
  const [quizError, setQuizError] = useState("");
  const [quizSource, setQuizSource] = useState("words");
  const [showStar, setShowStar] = useState(false);

  const today = new Date().toLocaleDateString('ko-KR', { month:'long', day:'numeric', weekday:'short' });
  const lv = LEVELS.find(item => item.id === level);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("englishBookmarks.v1");
      if (raw) {
        const saved = JSON.parse(raw);
        const ok = saved?.version === 1 && Array.isArray(saved.items) && saved.items.every(w => w && typeof w === "object" && !Array.isArray(w) && typeof w.word === "string" && ["pos","pronunciation","meaning","example","example_kr","tip"].every(k => w[k] == null || typeof w[k] === "string"));
        if (!ok) throw new Error("invalid");
        setBookmarks(saved.items);
      }
    } catch { bookmarkReadable.current = false; setBookmarkWarning("단어장을 불러오지 못했어요. 기존 데이터는 유지됩니다."); }
  }, []);

  const saveBookmark = (word) => {
    if (!bookmarkReadable.current) { setBookmarkWarning("기존 단어장을 읽을 수 없어 덮어쓰지 않았어요."); return; }
    const item = { word: word.word, pos: word.pos || "", meaning: word.meaning, example: word.example || "", example_kr: word.example_kr || "" };
    const next = bookmarks.some(w => sameWord(w.word, word.word)) ? bookmarks.filter(w => !sameWord(w.word, word.word)) : [...bookmarks, item];
    try {
      localStorage.setItem("englishBookmarks.v1", JSON.stringify({ version:1, items:next }));
      setBookmarks(next); setBookmarkWarning(""); queueStudyPush();
    } catch { setBookmarkWarning("단어장을 저장하지 못했어요. 브라우저 저장 공간을 확인해주세요."); }
  };

  const needPack = activeTab === "words" || activeTab === "quiz" ? "words" : activeTab === "talk" ? "talks" : activeTab === "grammar" ? "grammar" : null;
  useEffect(() => {
    if (!needPack || packs[needPack]) return;
    let alive = true;
    setLoading(needPack); setLoadError("");
    loadPack(needPack)
      .then(data => {
        if (!alive) return;
        setPacks(prev => (prev[needPack] ? prev : { ...prev, [needPack]: data }));
        setFocusTick(t => t + 1);
      })
      .catch(() => { if (alive) setLoadError("학습 자료를 불러오지 못했어요. 잠시 후 다시 시도해 주세요."); })
      .finally(() => { if (alive) setLoading(""); });
    return () => { alive = false; };
  }, [needPack, packs]);

  useEffect(() => {
    if (focusTick === 0) return;
    scrollToProgress(null);
  }, [focusTick]);

  // 화면이 바뀌면 첫 대사·빈칸 답을 초기화한다.
  useEffect(() => { setShownLines(1); }, [situationIdx, level]);
  useEffect(() => { setFillAnswers({}); setFillChecked(false); }, [grammarIdx, level]);

  const topics = packs.words?.topics || [];
  const situations = packs.talks?.situations || [];
  const points = packs.grammar?.points || [];
  const seed = dayIndex();

  const tIdx = pickIndex(topicIdx == null ? seed : topicIdx, topics.length);
  const sIdx = pickIndex(situationIdx == null ? seed : situationIdx, situations.length);
  const gIdx = pickIndex(grammarIdx == null ? seed : grammarIdx, points.length);

  const topic = topics.length ? topics[tIdx] : null;
  const words = topic?.levels?.[level] || [];
  const situation = situationAt(situations, sIdx);
  const talkPack = situation?.levels?.[level];
  const lines = talkPack?.lines || [];
  const point = points.length ? points[gIdx] : null;
  const grammarPack = point?.levels?.[level];
  const isBookmarked = (word) => bookmarks.some(w => sameWord(w.word, word.word));

  const openTab = (id) => { setActiveTab(id); setFocusTick(t => t + 1); };
  const chooseLevel = (id) => { setLevel(id); setQuiz(null); setQuizAnswer(null); setFocusTick(t => t + 1); };
  const nextTopic = () => { setTopicIdx(tIdx + 1); setExpandedWord(-1); setFocusTick(t => t + 1); };
  const nextSituation = () => { setSituationIdx(sIdx + 1); setShownLines(1); setFocusTick(t => t + 1); };
  const nextGrammar = () => { setGrammarIdx(gIdx + 1); setFillAnswers({}); setFillChecked(false); setFocusTick(t => t + 1); };
  const revealLine = () => { setShownLines(n => Math.min(n + 1, lines.length)); setFocusTick(t => t + 1); };
  const retryPack = () => { if (needPack) { packCache.delete(needPack); setPacks(prev => { const copy = { ...prev }; delete copy[needPack]; return copy; }); } };

  const newQuiz = (source = quizSource) => {
    setQuizSource(source);
    const pool = source === "bookmarks" ? quizPool([], level, bookmarks) : quizPool(topics, level, bookmarks);
    const item = buildQuiz(pool);
    if (!item) {
      setQuiz(null); setQuizAnswer(null);
      setQuizError(source === "bookmarks"
        ? "단어장에 단어가 4개 이상 있어야 내 단어 퀴즈를 만들 수 있어요."
        : "퀴즈를 만들 단어가 부족해요. 단어 탭을 먼저 열어 주세요.");
      return;
    }
    setQuizError(""); setQuiz(item); setQuizAnswer(null); setFocusTick(t => t + 1);
  };

  const answerQuiz = (option) => {
    if (quizAnswer || !quiz) return;
    setQuizAnswer(option); setQuizTotal(n => n + 1);
    if (option === quiz.answer) { setQuizScore(n => n + 1); setShowStar(true); setTimeout(() => setShowStar(false), 1600); }
  };

  // 퀴즈 탭을 처음 열면 바로 한 문제가 떠 있게 한다(대기 0초).
  useEffect(() => {
    if (activeTab !== "quiz" || quiz || quizError || !packs.words) return;
    newQuiz(quizSource);
  }, [activeTab, packs.words, level]);

  const grammarChecked = fillChecked;
  const grammarRight = grammarPack ? grammarPack.exercises.filter((ex, i) => grammarAnswerMatches(fillAnswers[i], ex.answer, ex.answers)).length : 0;

  return (
    <div className="eng-root" style={{ minHeight:"100vh", background:"#f2f5f0", fontFamily:"'Noto Sans KR','Apple SD Gothic Neo',sans-serif", paddingBottom:40 }}>
      <style>{CSS}</style>

      <div style={{ background:"#fff", borderBottom:"1px solid #e2eae0", padding:"16px 20px 14px", position:"sticky", top:0, zIndex:100 }}>
        <div style={{ maxWidth:640, margin:"0 auto", display:"flex", alignItems:"center", gap:12 }}>
          <button type="button" onClick={onBack} aria-label="뒤로 가기" style={{ width:36, height:36, borderRadius:10, border:"1.5px solid #c9d7d0", background:"#fff", cursor:"pointer", fontSize:18 }}>←</button>
          <div style={{ width:38, height:38, borderRadius:12, background:"linear-gradient(135deg,#2c5a40,#2c5a40)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:20 }}>🇺🇸</div>
          <div>
            <h1 style={{ margin:0, fontSize:17, fontWeight:800, color:"#1e2c25" }}>영어 학습</h1>
            <p style={{ margin:0, fontSize:11, color:"#62786d" }}>{today} · AI 0회</p>
            <UsageBadge style={{ marginTop:4 }} />
          </div>
          {quizTotal > 0 && (
            <div style={{ marginLeft:"auto", background:"#eef4eb", borderRadius:12, padding:"4px 12px", display:"flex", alignItems:"center", gap:4 }}>
              <span style={{ fontSize:14 }}>🏆</span>
              <span style={{ fontSize:13, fontWeight:800, color:"#2c5a40" }}>{quizScore}/{quizTotal}</span>
            </div>
          )}
        </div>
      </div>

      <div style={{ maxWidth:640, margin:"0 auto", padding:"16px 16px 0" }}>

        <div className="card" style={{ padding:"14px 16px" }}>
          <p style={{ margin:"0 0 10px", fontSize:12, fontWeight:800, color:"#62786d", textTransform:"uppercase", letterSpacing:1 }}>레벨 선택</p>
          <div className="eng-levels" role="group" aria-label="레벨 선택" style={{ display:"flex", gap:8 }}>
            {LEVELS.map(item => (
              <button key={item.id} type="button" aria-pressed={level===item.id} onClick={()=>chooseLevel(item.id)} className="eng-btn"
                style={{ flex:1, padding:"10px 8px", background:level===item.id?item.bg:"#f8faf7", border:`2px solid ${level===item.id?item.color:"transparent"}`, color:level===item.id?item.color:"#62786d", textAlign:"center" }}>
                <div style={{ fontSize:20, marginBottom:2 }}>{item.emoji}</div>
                <div style={{ fontSize:13, fontWeight:800 }}>{item.label}</div>
                <div style={{ fontSize:10, opacity:0.7 }}>{item.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <nav className="eng-tabs" aria-label="영어 학습 메뉴" style={{ display:"flex", gap:4, background:"#fff", border:"1px solid #e2eae0", borderRadius:16, padding:5, marginBottom:14, boxShadow:"0 8px 24px rgba(30,44,37,0.05)", overflowX:"auto" }}>
          {TABS.map(tab => (
            <button key={tab.id} type="button" aria-pressed={activeTab===tab.id} onClick={()=>openTab(tab.id)} className="eng-btn"
              style={{ flex:"1 0 auto", padding:"8px 10px", fontSize:11, fontWeight:activeTab===tab.id?800:500, background:activeTab===tab.id?"#2c5a40":"transparent", color:activeTab===tab.id?"#fff":"#62786d", textAlign:"center", minWidth:56 }}>
              <div style={{ fontSize:16 }}>{tab.label}</div>
              <div>{tab.id==="bookmarks"&&bookmarks.length>0 ? `${tab.name}(${bookmarks.length})` : tab.name}</div>
            </button>
          ))}
        </nav>

        {bookmarkWarning && <Notice tone="warn">{bookmarkWarning}</Notice>}
        {loadError && <Notice tone="error" title="자료를 불러오지 못했어요" actionLabel="다시 시도" onAction={retryPack}>{loadError}</Notice>}
        {quizError && activeTab === "quiz" && <Notice tone="warn" actionLabel="단어 탭에서 단어 보기" onAction={()=>openTab("words")}>{quizError}</Notice>}

        {activeTab==="words" && (
          <div className="fade-up">
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, marginBottom:10, flexWrap:"wrap" }}>
              <p style={{ margin:0, fontSize:13, color:"#46584f", fontWeight:700 }}>
                {topic ? `${topic.emoji} ${topic.title} · ${lv.emoji} ${lv.label} ${words.length}단어` : "오늘의 단어"}
              </p>
              <div style={{ display:"flex", gap:6 }}>
                <button type="button" onClick={nextTopic} className="eng-btn" style={{ padding:"6px 12px", background:"#eef4eb", color:"#2c5a40", fontSize:12, fontWeight:700 }}>🔄 다른 주제</button>
              </div>
            </div>
            {!topic && loading === "words" && <Notice>학습 자료를 불러오는 중…</Notice>}
            {words.map((word, i) => (
              <div key={word.word} className="card fade-up" style={{ cursor:"pointer", border:`1.5px solid ${expandedWord===i?lv.color:"#e2eae0"}`, background:expandedWord===i?lv.bg:"#fff" }}
                onClick={()=>setExpandedWord(expandedWord===i?-1:i)}>
                <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                  <div style={{ width:36, height:36, borderRadius:10, background:lv.bg, display:"flex", alignItems:"center", justifyContent:"center", fontSize:14, fontWeight:900, color:lv.color, flexShrink:0 }}>{i+1}</div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
                      <span style={{ fontSize:18, fontWeight:900, color:"#1e2c25" }}>{word.word}</span>
                      {word.pos && <span style={{ fontSize:11, background:"#f2f5f0", color:"#46584f", borderRadius:6, padding:"2px 6px", fontWeight:700 }}>{word.pos}</span>}
                      <SpeakButton text={word.word} />
                    </div>
                    <p style={{ margin:0, fontSize:13, color:"#46584f", fontWeight:600 }}>{word.meaning}</p>
                  </div>
                  <button type="button" aria-label={`${word.word} ${isBookmarked(word)?"단어장에서 삭제":"단어장에 저장"}`} aria-pressed={isBookmarked(word)} onClick={e=>{e.stopPropagation();saveBookmark(word);}} style={{ background:"none", border:"none", fontSize:20, cursor:"pointer", flexShrink:0 }}>
                    {isBookmarked(word)?"⭐":"☆"}
                  </button>
                </div>
                <button type="button" className="eng-toggle" aria-expanded={expandedWord===i} onClick={e=>{e.stopPropagation();setExpandedWord(expandedWord===i?-1:i)}}>{expandedWord===i?"예문 접기":"예문 보기"}</button>
                {expandedWord===i && (
                  <div style={{ marginTop:10, paddingTop:10, borderTop:`1px solid ${lv.color}33` }} className="fade-up">
                    <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
                      <p style={{ margin:0, fontSize:13, color:"#46584f", fontStyle:"italic", flex:1 }}>{word.example}</p>
                      <SpeakButton text={word.example} />
                    </div>
                    <p style={{ margin:0, fontSize:12, color:"#62786d" }}>{word.example_kr}</p>
                  </div>
                )}
              </div>
            ))}
            {topic && <p style={{ fontSize:12, color:"#62786d", textAlign:"center", margin:"4px 0 12px" }}>{topics.length}개 주제 × 4레벨 × 8단어 · 총 640단어를 미리 담아 두었어요.</p>}
          </div>
        )}

        {activeTab==="talk" && (
          <div className="fade-up">
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, marginBottom:10, flexWrap:"wrap" }}>
              <p style={{ margin:0, fontSize:13, color:"#46584f" }}>소리 내어 따라해보세요! 🎤</p>
              <button type="button" onClick={nextSituation} className="eng-btn" style={{ padding:"6px 12px", background:"#eef4eb", color:"#2c5a40", fontSize:12, fontWeight:700 }}>🔄 다른 상황</button>
            </div>
            {!situation && loading === "talks" && <Notice>회화 자료를 불러오는 중…</Notice>}
            {situation && (
              <div>
                <div className="card" style={{ background:`linear-gradient(135deg,${lv.bg},#fff)`, border:`1.5px solid ${lv.color}44`, padding:"14px 16px", marginBottom:12 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
                    <span style={{ fontSize:20 }}>{situation.emoji}</span>
                    <span style={{ fontSize:14, fontWeight:800, color:lv.color }}>{situation.title}</span>
                  </div>
                  <p style={{ margin:"0 0 6px", fontSize:13, color:"#46584f" }}>{situation.desc}</p>
                  <div style={{ background:"rgba(255,255,255,0.7)", borderRadius:10, padding:"6px 10px" }}>
                    <span style={{ fontSize:11, color:"#62786d" }}>💡 포인트: </span>
                    <span style={{ fontSize:11, color:lv.color, fontWeight:700 }}>{talkPack?.level_hint}</span>
                  </div>
                </div>
                <div className="card">
                  {lines.slice(0, shownLines).map((line, i) => {
                    const isA = line.speaker === "A";
                    return (
                      <div key={i} className="talk-bubble" style={{ marginBottom:16, display:"flex", flexDirection:"column", alignItems:isA?"flex-start":"flex-end" }}>
                        <div style={{ display:"flex", alignItems:"flex-end", gap:8, flexDirection:isA?"row":"row-reverse", maxWidth:"100%" }}>
                          <div style={{ width:32, height:32, borderRadius:"50%", background:isA?"#2c5a40":"#10b981", display:"flex", alignItems:"center", justifyContent:"center", fontSize:14, color:"#fff", fontWeight:800, flexShrink:0 }}>{line.speaker}</div>
                          <div style={{ maxWidth:"78%" }}>
                            <div style={{ background:isA?"#eef4eb":"#ecfdf5", borderRadius:isA?"4px 16px 16px 16px":"16px 4px 16px 16px", padding:"10px 14px", marginBottom:4 }}>
                              <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:4 }}>
                                <p style={{ margin:0, fontSize:15, fontWeight:700, color:"#1e2c25", flex:1 }}>{line.en}</p>
                                <SpeakButton text={line.en} />
                              </div>
                              <p style={{ margin:0, fontSize:12, color:"#777" }}>{line.kr}</p>
                              {line.key && <span style={{ display:"inline-block", marginTop:6, fontSize:11, background:isA?"#c1dbbc":"#a7f3d0", color:isA?"#305945":"#065f46", padding:"2px 8px", borderRadius:20, fontWeight:700 }}>📌 {line.key}</span>}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {shownLines < lines.length && (
                    <button type="button" onClick={revealLine} className="eng-btn" style={{ width:"100%", padding:"12px", background:"#f8faf7", color:"#2c5a40", fontSize:14, fontWeight:700, marginTop:8 }}>
                      다음 대사 보기 ({shownLines}/{lines.length}) →
                    </button>
                  )}
                  {shownLines >= lines.length && lines.length > 0 && (
                    <div style={{ textAlign:"center", marginTop:12, padding:"12px", background:"#f0fdf4", borderRadius:12 }}>
                      <p style={{ margin:0, fontSize:13, color:"#059669", fontWeight:700 }}>🎉 대화 완료! 처음부터 소리 내어 읽어보세요!</p>
                      <button type="button" onClick={()=>{setShownLines(1);setFocusTick(t => t + 1);}} className="eng-btn" style={{ marginTop:8, padding:"8px 16px", background:"#10b981", color:"#fff", fontSize:13, fontWeight:700 }}>🔄 다시 보기</button>
                    </div>
                  )}
                </div>
                <p style={{ fontSize:12, color:"#62786d", textAlign:"center", margin:"4px 0 12px" }}>20개 상황 × 4레벨 = 80편 · 모두 A의 말로 시작해요.</p>
              </div>
            )}
          </div>
        )}

        {activeTab==="grammar" && (
          <div className="fade-up">
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, marginBottom:10, flexWrap:"wrap" }}>
              <p style={{ margin:0, fontSize:13, color:"#46584f" }}>규칙을 발견하는 재미! 🔍</p>
              <button type="button" onClick={nextGrammar} className="eng-btn" style={{ padding:"6px 12px", background:"#eef4eb", color:"#2c5a40", fontSize:12, fontWeight:700 }}>🔄 다른 문법</button>
            </div>
            {!point && loading === "grammar" && <Notice>문법 자료를 불러오는 중…</Notice>}
            {grammarPack && (
              <div>
                <div className="card" style={{ background:`linear-gradient(135deg,${lv.bg},#fff)`, border:`1.5px solid ${lv.color}44` }}>
                  <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
                    <span style={{ fontSize:24 }}>✏️</span>
                    <h3 style={{ margin:0, fontSize:18, fontWeight:900, color:lv.color }}>{grammarPack.point}</h3>
                  </div>
                  <p style={{ margin:"0 0 14px", fontSize:14, color:"#46584f" }}>{grammarPack.description}</p>
                  <div className="eng-grammar-compare" style={{ display:"flex", gap:8, marginBottom:12 }}>
                    <div style={{ flex:1, background:"#fef2f2", border:"1.5px solid #fecaca", borderRadius:14, padding:"12px 14px" }}>
                      <p style={{ margin:"0 0 4px", fontSize:11, fontWeight:800, color:"#ef4444" }}>❌ 틀린 표현</p>
                      <p style={{ margin:0, fontSize:14, fontWeight:700, color:"#dc2626" }}>{grammarPack.wrong}</p>
                    </div>
                    <div style={{ flex:1, background:"#ecfdf5", border:"1.5px solid #6ee7b7", borderRadius:14, padding:"12px 14px" }}>
                      <p style={{ margin:"0 0 4px", fontSize:11, fontWeight:800, color:"#10b981" }}>✅ 맞는 표현</p>
                      <p style={{ margin:0, fontSize:14, fontWeight:700, color:"#059669" }}>{grammarPack.right}</p>
                      <SpeakButton text={grammarPack.right} />
                    </div>
                  </div>
                  <div style={{ background:"#fffbeb", borderRadius:10, padding:"8px 12px", marginBottom:8 }}>
                    <p style={{ margin:0, fontSize:12, color:"#92400e" }}>🔑 {grammarPack.wrong_reason}</p>
                  </div>
                  <div style={{ background:"#f0fdf4", borderRadius:10, padding:"8px 12px" }}>
                    <p style={{ margin:0, fontSize:12, color:"#065f46" }}>💡 기억 팁: {grammarPack.tip}</p>
                  </div>
                </div>

                <div className="card">
                  <p style={{ margin:"0 0 14px", fontSize:14, fontWeight:800, color:"#1e2c25" }}>📝 직접 써보기!</p>
                  {grammarPack.exercises.map((exercise, i) => {
                    const parts = exercise.sentence.split("____");
                    const userAnswer = fillAnswers[i] || "";
                    const right = grammarChecked && grammarAnswerMatches(userAnswer, exercise.answer, exercise.answers);
                    const wrong = grammarChecked && !right;
                    return (
                      <div key={i} style={{ marginBottom:14, padding:"12px 14px", borderRadius:14, background:grammarChecked?(right?"#ecfdf5":wrong?"#fef2f2":"#f8faf7"):"#f8faf7", border:`1.5px solid ${grammarChecked?(right?"#10b981":wrong?"#ef4444":"#c9d7d0"):"#c9d7d0"}` }}>
                        <div style={{ display:"flex", alignItems:"center", flexWrap:"wrap", gap:6, marginBottom:8 }}>
                          <span style={{ fontSize:14, color:"#1e2c25", fontWeight:600 }}>{parts[0]}</span>
                          <input aria-label={`${i+1}번 빈칸 답`} value={userAnswer} onChange={e=>setFillAnswers(prev=>({...prev,[i]:e.target.value}))} disabled={fillChecked}
                            placeholder={exercise.hint} style={{ width:110, padding:"6px 8px", border:`1.5px solid ${grammarChecked?(right?"#10b981":wrong?"#ef4444":"#c9d7d0"):"#c1dbbc"}`, borderRadius:8, fontSize:14, fontFamily:"inherit", background:"#fff", color:right?"#059669":wrong?"#ef4444":"#1e2c25", outline:"none", fontWeight:grammarChecked?700:400 }} />
                          {parts[1] && <span style={{ fontSize:14, color:"#1e2c25", fontWeight:600 }}>{parts[1]}</span>}
                        </div>
                        {grammarChecked && <p style={{ margin:0, fontSize:12, color:right?"#059669":"#ef4444", fontWeight:700 }}>{right?"✓ 정답!":`✗ 정답: ${grammarAnswers(exercise).join(" 또는 ")}`}</p>}
                      </div>
                    );
                  })}
                  {!fillChecked ? (
                    <button type="button" onClick={()=>{setFillChecked(true);setFocusTick(t => t + 1);}} className="eng-btn" style={{ width:"100%", padding:"13px", background:"linear-gradient(135deg,#2c5a40,#2c5a40)", color:"#fff", fontSize:14, fontWeight:800 }}>채점하기 ✓</button>
                  ) : (
                    <>
                      <p style={{ margin:"0 0 10px", textAlign:"center", fontSize:13, fontWeight:800, color:grammarRight===grammarPack.exercises.length?"#059669":"#2c5a40" }}>{grammarRight}/{grammarPack.exercises.length} 정답</p>
                      <button type="button" onClick={()=>{setFillAnswers({});setFillChecked(false);}} className="eng-btn" style={{ width:"100%", padding:"13px", background:"#f1f3ef", color:"#46584f", fontSize:14, fontWeight:700 }}>🔄 다시 풀기</button>
                    </>
                  )}
                </div>
                <p style={{ fontSize:12, color:"#62786d", textAlign:"center", margin:"4px 0 12px" }}>20개 문법 × 4레벨 = 80개 · 빈칸 문제 3개씩.</p>
              </div>
            )}
          </div>
        )}

        {activeTab==="quiz" && (
          <div className="fade-up">
            {quizTotal>0 && (
              <div className="card" style={{ background:"linear-gradient(135deg,#eef4eb,#e1ebd9)", border:"1.5px solid #c1dbbc", padding:"14px 16px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <div>
                  <p style={{ margin:0, fontSize:12, color:"#2c5a40", fontWeight:700 }}>퀴즈 점수</p>
                  <p style={{ margin:0, fontSize:24, fontWeight:900, color:"#305945" }}>{quizScore} / {quizTotal}</p>
                </div>
                <div style={{ fontSize:32 }}>{quizScore===quizTotal&&quizTotal>0?"🏆":quizScore>quizTotal/2?"😊":"💪"}</div>
              </div>
            )}
            {showStar && <div style={{ fontSize:34, textAlign:"center", animation:"starFloat 1.6s ease-out forwards" }}>⭐</div>}
            <div style={{ display:"flex", gap:6, marginBottom:10 }}>
              <button type="button" onClick={()=>newQuiz("words")} className="eng-btn" style={{ flex:1, padding:"8px 10px", background:quizSource==="words"?"#2c5a40":"#eef4eb", color:quizSource==="words"?"#fff":"#2c5a40", fontSize:12, fontWeight:800 }}>단어 팩 퀴즈</button>
              <button type="button" onClick={()=>newQuiz("bookmarks")} className="eng-btn" style={{ flex:1, padding:"8px 10px", background:quizSource==="bookmarks"?"#2c5a40":"#eef4eb", color:quizSource==="bookmarks"?"#fff":"#2c5a40", fontSize:12, fontWeight:800 }}>내 단어장({bookmarks.length})</button>
            </div>
            {!quiz && !quizError && <Notice>퀴즈를 준비하고 있어요…</Notice>}
            {quiz && (
              <div className="card">
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14, gap:8 }}>
                  <span style={{ background:"#eef4eb", color:"#2c5a40", padding:"4px 10px", borderRadius:20, fontSize:12, fontWeight:700 }}>🎯 {quiz.direction==="meaning"?"뜻 → 단어":"단어 → 뜻"}</span>
                  {quizAnswer && <button type="button" onClick={()=>newQuiz()} className="eng-btn" style={{ padding:"6px 12px", background:"#2c5a40", color:"#fff", fontSize:12, fontWeight:700 }}>다음 문제 →</button>}
                </div>
                <p style={{ margin:"0 0 16px", fontSize:16, fontWeight:800, color:"#1e2c25" }}>{quiz.question}</p>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {quiz.options.map((option, i) => {
                    const isCorrect = option === quiz.answer;
                    const isSelected = option === quizAnswer;
                    const isWrong = isSelected && !isCorrect;
                    return (
                      <button key={i} type="button" onClick={()=>answerQuiz(option)} className="eng-btn"
                        style={{ padding:"13px 16px", textAlign:"left", fontSize:14, fontWeight:isSelected||(isCorrect&&quizAnswer)?700:500,
                          background:!quizAnswer?"#f8faf7":isCorrect?"#ecfdf5":isWrong?"#fef2f2":"#f8faf7",
                          border:`2px solid ${!quizAnswer?"#c9d7d0":isCorrect?"#10b981":isWrong?"#ef4444":"#c9d7d0"}`,
                          color:!quizAnswer?"#333":isCorrect?"#059669":isWrong?"#ef4444":"#62786d",
                          cursor:quizAnswer?"default":"pointer", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                        <span>{option}</span>
                        {quizAnswer&&isCorrect&&<span>✓</span>}
                        {quizAnswer&&isWrong&&<span>✗</span>}
                      </button>
                    );
                  })}
                </div>
                {quizAnswer && (
                  <div style={{ marginTop:12, padding:"12px 14px", borderRadius:12, background:"#fffbeb", border:"1px solid #fde68a" }} className="fade-up">
                    <p style={{ margin:0, fontSize:13, color:"#92400e", whiteSpace:"pre-line" }}>💡 {quiz.explanation}</p>
                  </div>
                )}
              </div>
            )}
            <p style={{ fontSize:12, color:"#62786d", textAlign:"center", margin:"4px 0 12px" }}>단어 팩과 단어장으로 브라우저에서 바로 출제 · AI 0회 · 무제한.</p>
          </div>
        )}

        {activeTab==="bookmarks" && (
          <div className="fade-up">
            {bookmarks.length===0 ? (
              <div className="card" style={{ textAlign:"center", padding:"48px 24px" }}>
                <p style={{ fontSize:48, margin:"0 0 12px" }}>⭐</p>
                <h3 style={{ margin:"0 0 8px", fontSize:18, fontWeight:800, color:"#1e2c25" }}>나만의 단어장</h3>
                <p style={{ margin:0, fontSize:13, color:"#62786d" }}>단어 옆 ☆을 눌러서 저장해보세요!</p>
              </div>
            ) : (
              <>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10, gap:8, flexWrap:"wrap" }}>
                  <p style={{ margin:0, fontSize:13, color:"#46584f", fontWeight:700 }}>⭐ 저장된 단어 {bookmarks.length}개</p>
                  <div style={{ display:"flex", gap:6 }}>
                    <button type="button" onClick={()=>newQuiz("bookmarks") || openTab("quiz")} className="eng-btn" style={{ padding:"6px 12px", background:"#eef4eb", color:"#2c5a40", fontSize:12, fontWeight:700 }}>내 단어로 퀴즈</button>
                    <button type="button" onClick={()=>{setBookmarks([]); try{localStorage.setItem("englishBookmarks.v1", JSON.stringify({version:1,items:[]}));queueStudyPush();}catch{}}} className="eng-btn" style={{ padding:"6px 12px", background:"#fef2f2", color:"#ef4444", fontSize:12, fontWeight:700 }}>전체 삭제</button>
                  </div>
                </div>
                {bookmarks.map(word => (
                  <div key={word.word} className="card fade-up">
                    <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
                          <span style={{ fontSize:17, fontWeight:900, color:"#1e2c25" }}>{word.word}</span>
                          {word.pos && <span style={{ fontSize:11, background:"#f2f5f0", color:"#46584f", borderRadius:6, padding:"2px 6px", fontWeight:700 }}>{word.pos}</span>}
                          <SpeakButton text={word.word} />
                        </div>
                        <p style={{ margin:"3px 0 0", fontSize:13, color:"#46584f" }}>{word.meaning}</p>
                        {word.example && <p style={{ margin:"4px 0 0", fontSize:12, color:"#62786d", fontStyle:"italic" }}>{word.example}</p>}
                      </div>
                      <button type="button" aria-label={`${word.word} 단어장에서 삭제`} onClick={()=>saveBookmark(word)} style={{ background:"none", border:"none", fontSize:22, cursor:"pointer" }}>⭐</button>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        <div className="card" style={{ background:"#f8faf7", border:"1px dashed #c9d7d0", padding:"14px 16px", marginTop:16 }}>
          <p style={{ margin:0, fontSize:12, color:"#46584f", lineHeight:1.7 }}>
            ℹ️ <b>AI 사용 횟수 0회</b> · 단어 640개, 회화 80편, 문법 80개를 미리 담아 둔 자료라 화면이 바로 뜨고 사용 횟수도 줄지 않아요. 발음은 브라우저 기본 음성 기능을 씁니다.
          </p>
        </div>
      </div>
    </div>
  );
}
