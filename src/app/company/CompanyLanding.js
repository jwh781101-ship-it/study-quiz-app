'use client';

import { useEffect, useRef, useState } from 'react';

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

const CAPABILITIES = [
  {
    n: '01',
    title: '홈페이지 구축',
    sub: 'Brand & Corporate Web',
    desc:
      '회사와 브랜드를 대표하는 웹사이트를 Next.js·React로 직접 설계하고 만듭니다. 첫 화면에서 신뢰가 생기도록 비주얼과 모션을 다듬고, 검색 노출과 로딩 속도까지 함께 챙깁니다.',
    chips: ['반응형 웹', 'Next.js · React', 'SEO 최적화', '디자인 시스템', '모션그래픽'],
    icon: 'browser',
  },
  {
    n: '02',
    title: '노조 운영시스템',
    sub: 'Union Operations Platform',
    desc:
      '조합원 명단부터 투표, 복지몰, 회계 정산까지 흩어져 있던 실무를 한 화면에 모읍니다. 엑셀과 수기로 반복되던 일을 권한·이력·알림이 살아 있는 운영 플랫폼으로 바꿉니다.',
    chips: ['조합원 명단', '전자 투표·설문', '복지몰', '회계·정산', '알림 자동화', '권한 관리'],
    icon: 'users',
  },
  {
    n: '03',
    title: '업무자동화 툴 개발',
    sub: 'Automation & Data',
    desc:
      '매일 손으로 하던 수집·정리·보고를 자동화합니다. Google Apps Script, 크롤링, API 연동, AI 요약을 묶어 실제 업무 흐름에 맞는 도구를 만듭니다.',
    chips: ['Google Apps Script', '크롤링·데이터 수집', 'AI 대시보드', 'API 연동', '스케줄링'],
    icon: 'bolt',
  },
  {
    n: '04',
    title: 'AI · 웹/모바일 앱 개발',
    sub: 'AI Product Engineering',
    desc:
      'Gemini·Claude 같은 생성형 AI를 서비스 안에 자연스럽게 붙여 실제로 쓰이는 제품을 만듭니다. 인증, 결제, 데이터베이스, 배포와 운영까지 한 흐름으로 마무리합니다.',
    chips: ['Gemini · Claude', 'PWA · 모바일 앱', '결제·인증', 'Supabase', '사진 인식·OCR'],
    icon: 'spark',
  },
];

const PRODUCTS = [
  {
    name: 'AI시험도우미',
    en: 'AI Test Helper',
    url: 'https://aitestu.com',
    linkLabel: 'aitestu.com',
    state: '운영 중',
    desc:
      '사진 한 장으로 맞춤 문제를 만들고, 손글씨 답안까지 채점하는 학습 SaaS. 문제 출제부터 풀이·복습 기록까지 한 화면에서 이어집니다.',
    tags: ['Gemini', '사진 채점', '학습 기록 동기화'],
    a: '#5b74ff',
    b: '#9b6bff',
  },
  {
    name: '링크레시피',
    en: 'LinkRecipe',
    url: 'https://linkrecipe-production.up.railway.app/static/demo.html',
    linkLabel: '링크레시피 체험하기',
    state: '운영 중',
    desc:
      '요리 영상 링크를 넣으면 재료와 조리 순서를 뽑아 주고, 단계마다 음성으로 안내합니다. 보유한 재료로 만들 수 있는 요리도 추천합니다.',
    tags: ['영상 분석', '음성 가이드', 'Next.js'],
    a: '#ff7a59',
    b: '#ffb35c',
  },
  {
    name: '커피 모아',
    en: 'Coffee Moa',
    url: 'https://coffee-moa-voice.vercel.app',
    linkLabel: 'coffee-moa 열기',
    state: '운영 중',
    desc:
      '여러 명이 말로 주문하면 브랜드별로 나눠 주문표를 만들어 주는 단체 주문 도구. Gemini 음성 인식과 Google Sheets 집계를 연결했습니다.',
    tags: ['음성 인식', 'Google Sheets', '현장 인쇄'],
    a: '#c98b5a',
    b: '#e8c07d',
  },
  {
    name: '빠른 메모', en: 'Quick Memo', url: 'https://jwh781101-ship-it.github.io/quick-memo/demo.html', linkLabel: '빠른 메모 체험하기', state: '공개 서비스',
    desc: '생각과 할 일을 간편하게 기록하는 메모 앱입니다. 계정을 통해 여러 기기에서 메모를 이어서 확인할 수 있습니다.',
    tags: ['메모', '계정 동기화', 'PWA'], a: '#e6b64c', b: '#f6dc80',
  },
  {
    name: '한눈에 주식', en: 'Stockboard', url: 'https://jwh781101-ship-it.github.io/stockboard/?demo=1', linkLabel: '한눈에 주식 체험하기', state: '공개 서비스',
    desc: '관심 종목과 투자 현황을 한눈에 살펴볼 수 있도록 만든 주식 관리 앱입니다.',
    tags: ['관심 종목', '투자 현황', '모바일 웹'], a: '#42b99a', b: '#66a8f6',
  },
  {
    name: '운동 코치', en: 'Morning Coach', url: 'https://jwh781101-ship-it.github.io/morning-coach/', linkLabel: '운동 코치 열기', state: '공개 서비스',
    desc: '운동을 쉽게 시작하고 꾸준히 이어갈 수 있도록 돕는 모바일 운동 도우미입니다.',
    tags: ['운동 안내', '모바일 웹', '생활 도구'], a: '#ec735d', b: '#ffb466',
  },
  {
    name: '게임 허브', en: 'Game Hub', url: 'https://script.google.com/macros/s/AKfycbxul94SBRdzluRNEiDFYcbet_rXecijCcsO6RO-UigHnnNj8tw8-wdxmidKB7rC27ov-w/exec', linkLabel: '게임 허브 열기', state: '공개 서비스',
    desc: '직접 만든 캐주얼 게임들을 모아 즐기고 기록과 순위를 살펴볼 수 있는 게임 허브입니다.',
    tags: ['캐주얼 게임', '랭킹', '웹 게임'], a: '#a075ef', b: '#f59ac5',
  },
  {
    name: '노조 · 업무 자동화 툴',
    en: 'Operations Toolkit',
    url: null,
    linkLabel: null,
    state: '사내 운영',
    desc:
      '반복 업무를 대신하는 자체 도구 모음. 뉴스 수집·요약 봇, AI 사용량 대시보드, 회계 정산 자동화를 실제 조직 업무에 붙여 운영하고 있습니다.',
    tags: ['Apps Script', '뉴스 크롤링', '정산 자동화'],
    a: '#3ce0c0',
    b: '#4f9cff',
  },
];

const STACK = [
  'Next.js',
  'React',
  'TypeScript',
  'Node.js',
  'Vercel',
  'Railway',
  'Supabase',
  'PostgreSQL',
  'Google Apps Script',
  'Gemini API',
  'Claude API',
  'Web Speech API',
  'PWA',
  'GitHub Actions',
];

const FLOW = [
  { n: '01', t: '기획', d: '문제 정의·요구 정리' },
  { n: '02', t: '설계', d: '화면·데이터·API 설계' },
  { n: '03', t: '개발', d: '제품 수준 구현' },
  { n: '04', t: '테스트', d: '자동 테스트·검증' },
  { n: '05', t: '배포', d: 'CI/CD·도메인 연결' },
  { n: '06', t: '운영', d: '모니터링·개선' },
];

const TERMINAL = [
  { k: 'cmd', text: 'wonymakers deploy --prod' },
  { k: 'ok', text: '빌드 완료', tag: 'next build', time: '1.4s' },
  { k: 'ok', text: '자동 테스트 통과', tag: '517 / 517', time: '4.1s' },
  { k: 'ok', text: '프로덕션 배포', tag: 'main → vercel', time: '12s' },
  { k: 'gap' },
  { k: 'svc', text: 'aitestu.com', tag: '200', time: '142ms' },
  { k: 'svc', text: 'linkrecipe', tag: '200', time: '318ms' },
  { k: 'svc', text: 'coffee-moa', tag: '200', time: '201ms' },
  { k: 'gap' },
  { k: 'out', text: '모든 서비스 정상 · 다음 점검 06:00 KST' },
];

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */

function Icon({ name }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };
  if (name === 'browser') {
    return (
      <svg {...common} aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2.4" />
        <path d="M3 9.2h18" />
        <path d="M6.4 6.6h.01M9 6.6h.01" />
        <path d="M7 13h6M7 16.2h9" />
      </svg>
    );
  }
  if (name === 'users') {
    return (
      <svg {...common} aria-hidden="true">
        <circle cx="9.4" cy="7.6" r="3.2" />
        <path d="M15.4 19.4v-1.6a4 4 0 0 0-4-4H7.4a4 4 0 0 0-4 4v1.6" />
        <path d="M17.6 5.1a3 3 0 0 1 0 5.6" />
        <path d="M20.6 19.4v-1.4a3.6 3.6 0 0 0-2.4-3.3" />
      </svg>
    );
  }
  if (name === 'bolt') {
    return (
      <svg {...common} aria-hidden="true">
        <path d="M13.2 2.5 4.8 13.6h6l-1.1 7.9 8.6-11.4h-6.2l1.1-7.6Z" />
      </svg>
    );
  }
  return (
    <svg {...common} aria-hidden="true">
      <path d="M11.6 3.2 13.4 8l4.8 1.8-4.8 1.8-1.8 4.8-1.8-4.8L5 9.8 9.8 8l1.8-4.8Z" />
      <path d="M18.4 15.2l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8.8-2.1Z" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

function Counter({ to, suffix = '' }) {
  const [v, setV] = useState(0);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setV(to);
      return;
    }
    let raf = 0;
    let io = null;
    const run = () => {
      const t0 = performance.now();
      const dur = 1500;
      const step = (t) => {
        const p = Math.min(1, (t - t0) / dur);
        setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    if (!('IntersectionObserver' in window)) {
      run();
      return () => cancelAnimationFrame(raf);
    }
    io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            io.disconnect();
            run();
          }
        });
      },
      { threshold: 0.5 }
    );
    io.observe(el);
    return () => {
      if (io) io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to]);

  return (
    <span ref={ref}>
      {v}
      {suffix}
    </span>
  );
}

function Terminal() {
  const [idx, setIdx] = useState(0);
  const [partial, setPartial] = useState('');

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIdx(TERMINAL.length);
      return;
    }
    let i = 0;
    let c = 0;
    let timer = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const line = TERMINAL[i];
      if (!line) return;
      if (line.k === 'cmd' && c < line.text.length) {
        c += 1;
        setPartial(line.text.slice(0, c));
        timer = setTimeout(tick, 34);
        return;
      }
      i += 1;
      c = 0;
      setPartial('');
      setIdx(i);
      timer = setTimeout(tick, line.k === 'cmd' ? 420 : 260);
    };

    timer = setTimeout(tick, 620);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const renderLine = (line, i) => {
    if (line.k === 'gap') return <div key={i} className="wm-t-gap" />;
    if (line.k === 'cmd') {
      return (
        <div key={i} className="wm-t-line wm-t-cmd">
          <span className="wm-t-prompt">$</span>
          <span className="wm-t-text">{line.text}</span>
        </div>
      );
    }
    if (line.k === 'out') {
      return (
        <div key={i} className="wm-t-line wm-t-out">
          <span className="wm-t-arrow">›</span>
          <span className="wm-t-text">{line.text}</span>
        </div>
      );
    }
    return (
      <div key={i} className={`wm-t-line ${line.k === 'svc' ? 'wm-t-svc' : 'wm-t-ok'}`}>
        <span className="wm-t-mark">{line.k === 'svc' ? '●' : '✔'}</span>
        <span className="wm-t-text">{line.text}</span>
        <span className={`wm-t-tag ${line.k === 'svc' ? 'is-ok' : ''}`}>{line.tag}</span>
        <span className="wm-t-time">{line.time}</span>
      </div>
    );
  };

  return (
    <div className="wm-term-wrap">
      <div className="wm-term-glow" aria-hidden="true" />
      <div className="wm-term" aria-label="워니메이커스 배포 상태 예시">
        <div className="wm-term-bar">
          <span className="wm-dot" />
          <span className="wm-dot" />
          <span className="wm-dot" />
          <span className="wm-term-title">wonymakers — production</span>
          <span className="wm-term-live">
            <span className="wm-pulse" />
            live
          </span>
        </div>
        <div className="wm-term-body">
          {TERMINAL.slice(0, idx).map((line, i) => renderLine(line, i))}
          {idx < TERMINAL.length && TERMINAL[idx].k === 'cmd' && (
            <div className="wm-t-line wm-t-cmd">
              <span className="wm-t-prompt">$</span>
              <span className="wm-t-text">{partial}</span>
              <span className="wm-caret" />
            </div>
          )}
          {idx >= TERMINAL.length && (
            <div className="wm-t-line wm-t-cmd">
              <span className="wm-t-prompt">$</span>
              <span className="wm-caret" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function CompanyLanding() {
  const rootRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const items = Array.from(root.querySelectorAll('.wm-reveal'));
    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('wm-in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('wm-in');
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -7% 0px', threshold: 0.1 }
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const spot = (e) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  return (
    <div className="wm-root" ref={rootRef}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />

      {/* ambient background */}
      <div className="wm-bg" aria-hidden="true">
        <div className="wm-grid" />
        <div className="wm-orb wm-orb-a" />
        <div className="wm-orb wm-orb-b" />
        <div className="wm-orb wm-orb-c" />
        <div className="wm-vignette" />
      </div>

      <header className="wm-nav">
        <div className="wm-wrap wm-nav-in">
          <a className="wm-logo" href="/company" aria-label="워니메이커스 홈">
            <span className="wm-logo-mark">W</span>
            <span className="wm-logo-txt">
              워니메이커스<em>WONYMAKERS</em>
            </span>
          </a>
          <nav className="wm-nav-links" aria-label="페이지 이동">
            <a href="#capabilities">역량</a>
            <a href="#products">제품</a>
            <a href="#stack">기술</a>
            <a href="#contact">문의</a>
          </nav>
          <a
            className="wm-btn wm-btn-sm"
            href="mailto:hello@aitestu.com?subject=%5B%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8%20%EB%AC%B8%EC%9D%98%5D%20%EC%9B%8C%EB%8B%88%EB%A9%94%EC%9D%B4%EC%BB%A4%EC%8A%A4"
          >
            프로젝트 문의
          </a>
        </div>
      </header>

      <main>
        {/* ---------------- Hero ---------------- */}
        <section className="wm-hero">
          <div className="wm-wrap wm-hero-in">
            <div className="wm-hero-copy">
              <span className="wm-badge wm-reveal">
                <span className="wm-pulse" />
                소프트웨어 제품 스튜디오 · Since 2026
              </span>
              <h1 className="wm-h1 wm-reveal" style={{ '--d': '80ms' }}>
                좋은 아이디어를
                <br />
                <span className="wm-grad">쓸 수 있는 제품</span>으로.
              </h1>
              <p className="wm-lead wm-reveal" style={{ '--d': '160ms' }}>
                홈페이지부터 업무 시스템, AI 앱까지.
                워니메이커스가 직접 기획하고 만들며 운영합니다.
              </p>
              <div className="wm-cta wm-reveal" style={{ '--d': '240ms' }}>
                <a
                  className="wm-btn"
                  href="mailto:hello@aitestu.com?subject=%5B%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8%20%EB%AC%B8%EC%9D%98%5D%20%EC%9B%8C%EB%8B%88%EB%A9%94%EC%9D%B4%EC%BB%A4%EC%8A%A4"
                >
                  프로젝트 문의 <span aria-hidden="true">→</span>
                </a>
                <a className="wm-btn wm-btn-ghost" href="#products">
                  자체 서비스 보기
                </a>
              </div>
              <p className="wm-micro wm-reveal" style={{ '--d': '320ms' }}>
                응답 1–2 영업일 · <a href="mailto:hello@aitestu.com">hello@aitestu.com</a>
              </p>
            </div>


          </div>
          <span className="wm-photo-credit">이해를 돕기 위한 참고 이미지 · Unsplash</span>
        </section>

        {/* ---------------- Stats ---------------- */}
        <section className="wm-stats-sec">
          <div className="wm-wrap">
            <div className="wm-stats wm-reveal">
              <div className="wm-stat">
                <div className="wm-stat-n">
                  <Counter to={PRODUCTS.length} suffix="개" />
                </div>
                <p>직접 기획하고 개발한 제품과 도구</p>
              </div>
              <div className="wm-stat">
                <div className="wm-stat-n">
                  <Counter to={500} suffix="+" />
                </div>
                <p>배포 전 자동으로 돌리는 테스트</p>
              </div>
              <div className="wm-stat">
                <div className="wm-stat-n">
                  <Counter to={4} suffix="개" />
                </div>
                <p>실무에 바로 쓰는 개발 전문 분야</p>
              </div>
              <div className="wm-stat">
                <div className="wm-stat-n wm-stat-text">1–2일</div>
                <p>문의 응답 (영업일 기준)</p>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------- Capabilities ---------------- */}
        <section className="wm-sec" id="capabilities">
          <div className="wm-wrap">
            <div className="wm-sec-head wm-reveal">
              <span className="wm-eyebrow">Capabilities</span>
              <h2 className="wm-h2">
                만들 수 있는 것보다,
                <br />
                <span className="wm-grad-soft">끝까지 책임지는 일</span>을 합니다.
              </h2>
              <p className="wm-sec-desc">
                기획부터 설계, 개발, 배포, 운영까지 한 흐름으로 맡습니다. 네 가지 분야 모두 실제로
                운영 중인 서비스에서 출발한 방식입니다.
              </p>
            </div>

            <div className="wm-caps">
              {CAPABILITIES.map((c, i) => (
                <article
                  key={c.n}
                  className="wm-cap wm-reveal"
                  style={{ '--d': `${i * 90}ms` }}
                  onPointerMove={spot}
                >
                  <span className="wm-cap-num" aria-hidden="true">
                    {c.n}
                  </span>
                  <div className="wm-cap-ico">
                    <Icon name={c.icon} />
                  </div>
                  <p className="wm-cap-sub">{c.sub}</p>
                  <h3 className="wm-cap-title">{c.title}</h3>
                  <p className="wm-cap-desc">{c.desc}</p>
                  <ul className="wm-chips">
                    {c.chips.map((ch) => (
                      <li key={ch}>{ch}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------- Products ---------------- */}
        <section className="wm-sec" id="products">
          <div className="wm-wrap">
            <div className="wm-sec-head wm-reveal">
              <span className="wm-eyebrow">Products &amp; Work</span>
              <h2 className="wm-h2">
                직접 만들고, 직접 운영합니다.
              </h2>
              <p className="wm-sec-desc">
                공부와 요리, 메모와 운동, 조직 업무까지. 일상과 현장에서 필요한 것을 직접 만들었습니다.
              </p>
            </div>

            <div className="wm-prods">
              {PRODUCTS.map((p, i) => (
                <article
                  key={p.name}
                  className="wm-prod wm-reveal"
                  style={{ '--d': `${i * 80}ms`, '--a': p.a, '--b': p.b }}
                  onPointerMove={spot}
                >
                  <div className="wm-shot" aria-hidden="true">
                    <div className="wm-shot-top">
                      <span />
                      <span />
                      <span />
                    </div>
                    <div className="wm-shot-ui">
                      <div className="wm-shot-tile" />
                      <div className="wm-shot-lines">
                        <i className="l1" />
                        <i className="l2" />
                        <i className="l3" />
                      </div>
                    </div>
                    <div className="wm-shot-pill">{p.en}</div>
                    <div className="wm-shot-sheen" />
                  </div>

                  <div className="wm-prod-body">
                    <div className="wm-prod-head">
                      <h3>{p.name}</h3>
                      <span className={`wm-state ${p.url ? 'is-live' : 'is-in'}`}>
                        <span className="wm-pulse" />
                        {p.state}
                      </span>
                    </div>
                    <p className="wm-prod-desc">{p.desc}</p>
                    <ul className="wm-chips">
                      {p.tags.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                    {p.url ? (
                      <a
                        className="wm-prod-link"
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {p.linkLabel} <span aria-hidden="true">↗</span>
                      </a>
                    ) : (
                      <a className="wm-prod-link" href="#contact">
                        도입 문의 <span aria-hidden="true">→</span>
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <p className="wm-note wm-reveal">
              그 밖에 아침 운동 코치 같은 실험적인 PWA도 직접 만들어 쓰고 있습니다.
            </p>
          </div>
        </section>

        {/* ---------------- Stack & Motion ---------------- */}
        <section className="wm-sec" id="stack">
          <div className="wm-wrap">
            <div className="wm-sec-head wm-reveal">
              <span className="wm-eyebrow">Tech &amp; Process</span>
              <h2 className="wm-h2">익숙한 도구로, 검증된 방식으로.</h2>
              <p className="wm-sec-desc">
                유행하는 스택을 나열하기보다, 운영까지 버티는 조합을 씁니다. 모든 배포는 자동 테스트를
                통과한 뒤에 나갑니다.
              </p>
            </div>
          </div>

          <div className="wm-marquees wm-reveal">
            <div className="wm-marquee">
              <div className="wm-track">
                {[...STACK, ...STACK].map((t, i) => (
                  <span className="wm-tech" key={`a-${i}`}>
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <div className="wm-marquee wm-marquee-rev">
              <div className="wm-track">
                {[...STACK.slice().reverse(), ...STACK.slice().reverse()].map((t, i) => (
                  <span className="wm-tech" key={`b-${i}`}>
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="wm-wrap">
            <div className="wm-flow-wrap wm-reveal">
              <div className="wm-flow-line" aria-hidden="true">
                <span className="wm-flow-spark" />
              </div>
              <ol className="wm-flow">
                {FLOW.map((f) => (
                  <li key={f.n} className="wm-flow-item">
                    <span className="wm-flow-dot">{f.n}</span>
                    <strong>{f.t}</strong>
                    <em>{f.d}</em>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ---------------- Contact ---------------- */}
        <section className="wm-sec wm-sec-contact" id="contact">
          <div className="wm-wrap">
            <div className="wm-contact wm-reveal">
              <div className="wm-contact-glow" aria-hidden="true" />
              <div className="wm-contact-main">
                <span className="wm-eyebrow">Contact</span>
                <h2 className="wm-h2">
                  만들고 싶은 것이
                  <br />
                  있으신가요?
                </h2>
                <p className="wm-sec-desc">
                  홈페이지, 조직 운영 시스템, 업무 자동화, AI 앱 — 무엇이든 지금 쓰는 방식부터 듣고
                  가장 작게 시작할 수 있는 방법을 제안합니다.
                </p>
                <div className="wm-cta">
                  <a
                    className="wm-btn"
                    href="mailto:hello@aitestu.com?subject=%5B%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8%20%EB%AC%B8%EC%9D%98%5D%20%EC%9B%8C%EB%8B%88%EB%A9%94%EC%9D%B4%EC%BB%A4%EC%8A%A4"
                  >
                    hello@aitestu.com <span aria-hidden="true">→</span>
                  </a>
                </div>
                <p className="wm-micro">영업일 기준 1–2일 안에 답장드립니다.</p>
              </div>

              <dl className="wm-biz">
                <div>
                  <dt>상호</dt>
                  <dd>워니메이커스 (WonyMakers)</dd>
                </div>
                <div>
                  <dt>대표</dt>
                  <dd>정원희</dd>
                </div>
                <div>
                  <dt>사업자등록번호</dt>
                  <dd>414-05-69130</dd>
                </div>
                <div>
                  <dt>사업자 구분</dt>
                  <dd>개인사업자 · 응용 소프트웨어 개발 및 공급업</dd>
                </div>
                <div>
                  <dt>주소</dt>
                  <dd>경기도 하남시 미사강변대로 270</dd>
                </div>
                <div>
                  <dt>이메일</dt>
                  <dd>
                    <a href="mailto:hello@aitestu.com">hello@aitestu.com</a>
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      </main>

      <footer className="wm-footer">
        <div className="wm-wrap wm-footer-in">
          <div className="wm-footer-brand">
            <span className="wm-logo-mark wm-logo-mark-sm">W</span>
            <div>
              <strong>워니메이커스</strong>
              <span>소프트웨어 제품 스튜디오</span>
            </div>
          </div>
          <p className="wm-footer-legal">
            상호 워니메이커스 · 대표 정원희 · 사업자등록번호 414-05-69130 · 경기도 하남시
            미사강변대로 270
            <br />© 2026 WonyMakers. All rights reserved.
          </p>
          <nav className="wm-footer-links" aria-label="바로가기">
            <a href="https://aitestu.com">AI시험도우미</a>
            <a href="/privacy">개인정보처리방침</a>
            <a href="/terms">이용약관</a>
            <a href="mailto:hello@aitestu.com">문의</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const CSS = `
.wm-root{
  --bg:#06070d;
  --ink:#eef1f8;
  --muted:#9aa4ba;
  --dim:#6b7488;
  --line:rgba(255,255,255,.085);
  --brand:#7b8bff;
  --brand-2:#3ce0c0;
  --brand-3:#b98bff;
  position:relative;
  min-height:100vh;
  background:var(--bg);
  color:var(--ink);
  font-family:'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',system-ui,sans-serif;
  font-size:16px;
  line-height:1.65;
  letter-spacing:-.011em;
  word-break:keep-all;
  overflow-x:clip;
  -webkit-font-smoothing:antialiased;
  text-rendering:optimizeLegibility;
}
.wm-root *{box-sizing:border-box}
.wm-root a{color:inherit;text-decoration:none}
.wm-root h1,.wm-root h2,.wm-root h3,.wm-root p,.wm-root ul,.wm-root ol,.wm-root dl,.wm-root dd{margin:0;padding:0}
.wm-root ul,.wm-root ol{list-style:none}
.wm-wrap{width:100%;max-width:1180px;margin:0 auto;padding:0 28px}

/* ---------- ambient ---------- */
.wm-bg{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden}
.wm-grid{
  position:absolute;inset:-10%;
  background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);
  background-size:76px 76px;
  -webkit-mask-image:radial-gradient(120% 90% at 50% 0%,#000 0%,rgba(0,0,0,.55) 45%,transparent 78%);
  mask-image:radial-gradient(120% 90% at 50% 0%,#000 0%,rgba(0,0,0,.55) 45%,transparent 78%);
  animation:wm-grid-pan 40s linear infinite;
}
.wm-orb{position:absolute;border-radius:50%;filter:blur(70px);opacity:.5;will-change:transform}
.wm-orb-a{width:620px;height:620px;top:-220px;left:-120px;background:radial-gradient(circle,rgba(90,110,255,.55),transparent 66%);animation:wm-float1 22s ease-in-out infinite alternate}
.wm-orb-b{width:560px;height:560px;top:-60px;right:-160px;background:radial-gradient(circle,rgba(60,224,192,.34),transparent 66%);animation:wm-float2 26s ease-in-out infinite alternate}
.wm-orb-c{width:700px;height:700px;bottom:-360px;left:38%;background:radial-gradient(circle,rgba(150,90,255,.28),transparent 68%);animation:wm-float3 30s ease-in-out infinite alternate}
.wm-vignette{position:absolute;inset:0;background:radial-gradient(100% 70% at 50% 0%,transparent 40%,rgba(6,7,13,.75) 100%)}

/* ---------- reveal ---------- */
.wm-reveal{opacity:0;transform:translateY(26px);filter:blur(6px);transition:opacity .95s cubic-bezier(.16,.8,.3,1),transform .95s cubic-bezier(.16,.8,.3,1),filter .95s cubic-bezier(.16,.8,.3,1);transition-delay:var(--d,0ms)}
.wm-reveal.wm-in{opacity:1;transform:none;filter:none}

/* ---------- nav ---------- */
.wm-nav{position:sticky;top:0;z-index:40;background:rgba(6,7,13,.72);backdrop-filter:blur(16px) saturate(140%);-webkit-backdrop-filter:blur(16px) saturate(140%);border-bottom:1px solid rgba(255,255,255,.06)}
.wm-nav-in{display:flex;align-items:center;justify-content:space-between;gap:18px;height:70px}
.wm-logo{display:flex;align-items:center;gap:11px}
.wm-logo-mark{
  display:inline-flex;align-items:center;justify-content:center;
  width:34px;height:34px;border-radius:10px;font-weight:800;font-size:17px;color:#05070d;
  background:linear-gradient(135deg,var(--brand-2),#8ea2ff 55%,var(--brand-3));
  box-shadow:0 6px 20px -6px rgba(120,140,255,.85);
  letter-spacing:-.04em;
}
.wm-logo-mark-sm{width:28px;height:28px;border-radius:8px;font-size:14px}
.wm-logo-txt{display:flex;flex-direction:column;line-height:1.1;font-weight:800;font-size:16px;letter-spacing:-.02em}
.wm-logo-txt em{font-style:normal;font-size:9px;letter-spacing:.22em;color:var(--dim);font-weight:700;margin-top:3px}
.wm-nav-links{display:flex;gap:26px;font-size:14px;color:var(--muted);font-weight:600}
.wm-nav-links a{position:relative;transition:color .25s}
.wm-nav-links a::after{content:'';position:absolute;left:0;right:100%;bottom:-6px;height:1px;background:var(--brand-2);transition:right .3s ease}
.wm-nav-links a:hover{color:#fff}
.wm-nav-links a:hover::after{right:0}

/* ---------- buttons ---------- */
.wm-btn{
  display:inline-flex;align-items:center;gap:8px;
  padding:14px 24px;border-radius:12px;font-size:15px;font-weight:700;letter-spacing:-.01em;
  color:#06070d;background:linear-gradient(135deg,#8df3dc,#9aa7ff 60%,#c9a7ff);
  box-shadow:0 14px 34px -16px rgba(130,150,255,.9);
  transition:transform .3s cubic-bezier(.2,.7,.3,1),box-shadow .3s,filter .3s;
}
.wm-btn:hover{transform:translateY(-2px);filter:brightness(1.06);box-shadow:0 20px 44px -18px rgba(130,150,255,1)}
.wm-btn-sm{padding:9px 16px;font-size:13.5px;border-radius:10px}
.wm-btn-ghost{background:rgba(255,255,255,.05);color:var(--ink);border:1px solid rgba(255,255,255,.16);box-shadow:none;backdrop-filter:blur(8px)}
.wm-btn-ghost:hover{background:rgba(255,255,255,.09);box-shadow:0 14px 30px -20px rgba(0,0,0,.9)}

/* ---------- hero ---------- */
.wm-hero{position:relative;z-index:1;padding:96px 0 44px}
.wm-hero-in{display:grid;grid-template-columns:1.05fr .95fr;gap:56px;align-items:center}
.wm-badge{display:inline-flex;align-items:center;gap:9px;font-size:12.5px;font-weight:700;letter-spacing:.02em;color:#c7d0e6;padding:7px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04)}
.wm-pulse{width:6px;height:6px;border-radius:50%;background:var(--brand-2);box-shadow:0 0 0 0 rgba(60,224,192,.7);animation:wm-pulse 2.2s infinite}
.wm-h1{margin-top:26px!important;font-size:clamp(2.5rem,5.1vw,4.15rem);line-height:1.1;font-weight:800;letter-spacing:-.042em}
.wm-grad{background:linear-gradient(100deg,#a9b6ff 0%,#7de9d0 55%,#d7b6ff 100%);-webkit-background-clip:text;background-clip:text;color:transparent}
.wm-grad-soft{background:linear-gradient(100deg,#cfd6ff,#8ee8d5);-webkit-background-clip:text;background-clip:text;color:transparent}
.wm-lead{margin-top:24px!important;color:#aeb8cf;font-size:17px;line-height:1.78;max-width:560px}
.wm-cta{display:flex;flex-wrap:wrap;gap:12px;margin-top:32px}
.wm-micro{margin-top:18px!important;font-size:13px;color:var(--dim)}
.wm-micro a{color:#a9b6ff}

/* ---------- terminal ---------- */
.wm-hero-visual{position:relative}
.wm-term-wrap{position:relative}
.wm-term-glow{position:absolute;inset:-18px -12px -26px;background:radial-gradient(60% 60% at 50% 40%,rgba(110,130,255,.42),transparent 70%);filter:blur(28px);z-index:0}
.wm-term{position:relative;z-index:1;border-radius:18px;border:1px solid rgba(255,255,255,.13);background:linear-gradient(170deg,rgba(19,24,40,.97),rgba(8,10,18,.99));box-shadow:0 50px 90px -50px rgba(0,0,0,.95),inset 0 1px 0 rgba(255,255,255,.07);overflow:hidden;font-family:ui-monospace,'SF Mono',SFMono-Regular,Menlo,'D2Coding',monospace;font-size:12.5px;line-height:1.5}
.wm-term-bar{display:flex;align-items:center;gap:7px;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.025)}
.wm-dot{width:9px;height:9px;border-radius:50%;background:#3a3f52}
.wm-dot:nth-child(1){background:#ff6d6d}
.wm-dot:nth-child(2){background:#ffc94d}
.wm-dot:nth-child(3){background:#4ddc8a}
.wm-term-title{margin-left:8px;font-size:11.5px;color:#8d97ad;letter-spacing:.02em}
.wm-term-live{margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:10.5px;color:#7ff0d5;letter-spacing:.12em;text-transform:uppercase}
.wm-term-body{padding:18px 18px 22px;min-height:298px}
.wm-t-line{display:flex;align-items:center;gap:8px;height:24px;white-space:nowrap;animation:wm-line-in .35s ease both}
.wm-t-gap{height:10px}
.wm-t-prompt{color:var(--brand-2)}
.wm-t-text{color:#d5dcec;overflow:hidden;text-overflow:ellipsis}
.wm-t-mark{color:#4ddc8a;font-size:10px}
.wm-t-svc .wm-t-mark{color:#4ddc8a;font-size:8px;animation:wm-pulse 2.4s infinite}
.wm-t-tag{margin-left:auto;font-size:10px;letter-spacing:.04em;padding:1px 7px;border-radius:5px;color:#9aa4ba;background:rgba(255,255,255,.06)}
.wm-t-tag.is-ok{color:#7ff0d5;background:rgba(60,224,192,.12)}
.wm-t-time{width:52px;text-align:right;font-size:10.5px;color:#6b7488}
.wm-t-out .wm-t-text{color:#8f9ab1}
.wm-t-arrow{color:var(--brand-3)}
.wm-caret{display:inline-block;width:7px;height:14px;background:var(--brand-2);animation:wm-blink 1.05s steps(1) infinite;transform:translateY(1px)}
.wm-float{position:absolute;z-index:2;font-size:11.5px;font-weight:600;letter-spacing:.01em;color:#cdd6ea;padding:8px 13px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(14,18,30,.86);backdrop-filter:blur(10px);box-shadow:0 16px 34px -22px rgba(0,0,0,.95);display:inline-flex;align-items:center;gap:7px;animation:wm-bob 7s ease-in-out infinite}
.wm-float-a{right:-14px;top:auto;bottom:-18px}
.wm-float-b{left:-18px;top:-20px;animation-delay:-3s;color:#a9b6ff}

/* ---------- stats ---------- */
.wm-stats-sec{position:relative;z-index:1;padding:34px 0 12px}
.wm-stats{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.012));overflow:hidden}
.wm-stat{padding:26px 26px 24px;border-right:1px solid var(--line);position:relative}
.wm-stat:last-child{border-right:0}
.wm-stat-n{font-size:38px;font-weight:800;letter-spacing:-.04em;line-height:1.1;font-variant-numeric:tabular-nums;background:linear-gradient(120deg,#ffffff,#b9c4ff 70%,#8fe9d6);-webkit-background-clip:text;background-clip:text;color:transparent}
.wm-stat-text{font-size:30px}
.wm-stat p{margin-top:8px!important;font-size:13px;color:var(--muted);line-height:1.5}

/* ---------- sections ---------- */
.wm-sec{position:relative;z-index:1;padding:104px 0;scroll-margin-top:86px}
.wm-sec + .wm-sec{border-top:1px solid rgba(255,255,255,.055)}
.wm-sec-head{max-width:720px;margin-bottom:48px}
.wm-eyebrow{display:inline-flex;align-items:center;gap:10px;font-size:11.5px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;color:var(--brand-2)}
.wm-eyebrow::before{content:'';width:26px;height:1px;background:linear-gradient(90deg,var(--brand-2),transparent)}
.wm-h2{margin-top:18px!important;font-size:clamp(1.8rem,3.3vw,2.6rem);line-height:1.24;font-weight:800;letter-spacing:-.035em}
.wm-sec-desc{margin-top:18px!important;color:#a5b0c7;font-size:15.5px;line-height:1.78;max-width:640px}

/* ---------- capabilities ---------- */
.wm-caps{display:grid;grid-template-columns:repeat(2,1fr);gap:18px}
.wm-cap{position:relative;padding:32px 30px 28px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.012));overflow:hidden;transition:transform .5s cubic-bezier(.2,.7,.3,1),border-color .45s,box-shadow .5s}
.wm-cap::before{content:'';position:absolute;inset:0;background:radial-gradient(320px circle at var(--mx,50%) var(--my,0%),rgba(124,140,255,.17),transparent 68%);opacity:0;transition:opacity .45s;pointer-events:none}
.wm-cap:hover{transform:translateY(-5px);border-color:rgba(123,139,255,.4);box-shadow:0 34px 70px -46px rgba(90,110,255,.9)}
.wm-cap:hover::before{opacity:1}
.wm-cap-num{position:absolute;top:14px;right:22px;font-size:58px;font-weight:800;letter-spacing:-.06em;color:rgba(255,255,255,.045);font-variant-numeric:tabular-nums;line-height:1}
.wm-cap-ico{display:inline-flex;align-items:center;justify-content:center;width:46px;height:46px;border-radius:13px;color:#c7d2ff;background:linear-gradient(150deg,rgba(123,139,255,.24),rgba(60,224,192,.12));border:1px solid rgba(255,255,255,.13);box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}
.wm-cap-sub{margin-top:18px!important;font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#7f8aa2}
.wm-cap-title{margin-top:6px!important;font-size:21px;font-weight:800;letter-spacing:-.025em}
.wm-cap-desc{margin-top:12px!important;color:#a3aec5;font-size:14.5px;line-height:1.75}
.wm-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:20px}
.wm-chips li{font-size:11.5px;font-weight:600;color:#c3cce0;padding:5px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.035)}

/* ---------- products ---------- */
.wm-prods{display:grid;grid-template-columns:repeat(2,1fr);gap:20px}
.wm-prod{position:relative;border-radius:22px;border:1px solid var(--line);background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.012));overflow:hidden;transition:transform .5s cubic-bezier(.2,.7,.3,1),border-color .45s,box-shadow .5s}
.wm-prod::before{content:'';position:absolute;inset:0;background:radial-gradient(360px circle at var(--mx,50%) var(--my,0%),color-mix(in srgb,var(--a) 16%,transparent),transparent 70%);opacity:0;transition:opacity .45s;pointer-events:none;z-index:2}
.wm-prod:hover{transform:translateY(-5px);border-color:rgba(255,255,255,.2);box-shadow:0 40px 80px -50px rgba(0,0,0,1)}
.wm-prod:hover::before{opacity:1}
.wm-prod:hover .wm-shot-sheen{transform:translateX(160%)}
.wm-shot{position:relative;height:142px;padding:14px 18px 0;overflow:hidden;background:radial-gradient(120% 140% at 20% 0%,color-mix(in srgb,var(--a) 30%,transparent),transparent 62%),radial-gradient(110% 120% at 100% 110%,color-mix(in srgb,var(--b) 24%,transparent),transparent 60%),#0a0d16;border-bottom:1px solid rgba(255,255,255,.08)}
.wm-shot-top{display:flex;gap:5px}
.wm-shot-top span{width:7px;height:7px;border-radius:50%;background:rgba(255,255,255,.22)}
.wm-shot-ui{display:flex;gap:12px;margin-top:16px;align-items:flex-start}
.wm-shot-tile{width:54px;height:54px;border-radius:14px;background:linear-gradient(140deg,var(--a),var(--b));box-shadow:0 12px 28px -14px var(--a);flex:none}
.wm-shot-lines{flex:1;display:flex;flex-direction:column;gap:8px;padding-top:4px}
.wm-shot-lines i{display:block;height:9px;border-radius:5px;background:rgba(255,255,255,.16)}
.wm-shot-lines .l1{width:62%}
.wm-shot-lines .l2{width:88%;background:rgba(255,255,255,.1)}
.wm-shot-lines .l3{width:44%;background:rgba(255,255,255,.08)}
.wm-shot-pill{position:absolute;right:18px;bottom:14px;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:rgba(255,255,255,.82);padding:4px 9px;border-radius:6px;background:rgba(0,0,0,.34);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(6px)}
.wm-shot-sheen{position:absolute;top:0;bottom:0;width:45%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.12),transparent);transform:translateX(-160%) skewX(-14deg);transition:transform 1.1s cubic-bezier(.2,.7,.3,1);pointer-events:none}
.wm-prod-body{padding:24px 26px 26px;position:relative;z-index:3}
.wm-prod-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.wm-prod-head h3{font-size:19px;font-weight:800;letter-spacing:-.025em}
.wm-state{display:inline-flex;align-items:center;gap:6px;font-size:10.5px;font-weight:700;letter-spacing:.05em;color:#7ff0d5;padding:4px 9px;border-radius:999px;border:1px solid rgba(60,224,192,.26);background:rgba(60,224,192,.09);white-space:nowrap}
.wm-state.is-in{color:#c6b3ff;border-color:rgba(185,139,255,.28);background:rgba(185,139,255,.1)}
.wm-state.is-in .wm-pulse{background:#b98bff;box-shadow:none}
.wm-prod-desc{margin-top:12px!important;font-size:14px;color:#a3aec5;line-height:1.72}
.wm-prod-link{display:inline-flex;align-items:center;gap:6px;margin-top:18px;font-size:13.5px;font-weight:700;color:#b9c4ff;transition:color .25s,gap .25s}
.wm-prod-link:hover{color:#fff;gap:9px}
.wm-note{margin-top:26px!important;font-size:13px;color:var(--dim);text-align:center}

/* ---------- marquee ---------- */
.wm-marquees{display:flex;flex-direction:column;gap:12px;margin-top:8px;padding:8px 0}
.wm-marquee{overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)}
.wm-track{display:flex;width:max-content;animation:wm-scroll 38s linear infinite}
.wm-marquee-rev .wm-track{animation-direction:reverse;animation-duration:46s}
.wm-marquee:hover .wm-track{animation-play-state:paused}
.wm-tech{font-family:ui-monospace,'SF Mono',Menlo,monospace;font-size:12.5px;color:#c3cce0;padding:9px 16px;margin-right:10px;border-radius:10px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.03);white-space:nowrap}

/* ---------- flow ---------- */
.wm-flow-wrap{position:relative;margin-top:52px;padding:30px 0 0;border-top:1px solid rgba(255,255,255,.07)}
.wm-flow-line{position:absolute;top:52px;left:6%;right:6%;height:1px;background:repeating-linear-gradient(90deg,rgba(123,139,255,.45) 0 5px,transparent 5px 13px);overflow:visible}
.wm-flow-spark{position:absolute;top:-2px;width:56px;height:5px;border-radius:99px;background:linear-gradient(90deg,transparent,var(--brand-2),transparent);filter:drop-shadow(0 0 8px rgba(60,224,192,.9));animation:wm-sweep 6s linear infinite}
.wm-flow{position:relative;display:grid;grid-template-columns:repeat(6,1fr);gap:8px}
.wm-flow-item{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding-right:6px}
.wm-flow-dot{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:13px;font-size:12px;font-weight:800;color:#cfd6ea;background:#0b0e18;border:1px solid rgba(255,255,255,.14);box-shadow:0 0 0 6px rgba(6,7,13,1);font-variant-numeric:tabular-nums}
.wm-flow-item strong{margin-top:12px;font-size:14.5px;font-weight:800;letter-spacing:-.01em}
.wm-flow-item em{font-style:normal;font-size:12px;color:var(--dim);line-height:1.5}

/* ---------- contact ---------- */
.wm-sec-contact{padding-bottom:120px}
.wm-contact{position:relative;display:grid;grid-template-columns:1.15fr .85fr;gap:48px;align-items:center;padding:52px 54px;border-radius:26px;border:1px solid rgba(255,255,255,.12);overflow:hidden;background:radial-gradient(120% 150% at 0% 0%,rgba(110,125,255,.22),transparent 58%),radial-gradient(110% 130% at 100% 110%,rgba(60,224,192,.16),transparent 58%),#080b14}
.wm-contact-glow{position:absolute;top:-120px;left:-80px;width:420px;height:420px;border-radius:50%;background:radial-gradient(circle,rgba(123,139,255,.35),transparent 66%);filter:blur(60px);pointer-events:none}
.wm-contact-main{position:relative;z-index:1}
.wm-contact .wm-h2{margin-top:16px!important}
.wm-biz{position:relative;z-index:1;display:flex;flex-direction:column;gap:0;border-left:1px solid rgba(255,255,255,.1);padding-left:40px}
.wm-biz > div{display:grid;grid-template-columns:96px 1fr;gap:14px;padding:11px 0;border-bottom:1px dashed rgba(255,255,255,.08);font-size:13.5px}
.wm-biz > div:last-child{border-bottom:0}
.wm-biz dt{color:var(--dim);font-weight:600}
.wm-biz dd{color:#dde3f1}
.wm-biz a{color:#a9b6ff;border-bottom:1px solid rgba(169,182,255,.35)}

/* ---------- footer ---------- */
.wm-footer{position:relative;z-index:1;border-top:1px solid rgba(255,255,255,.07);background:rgba(4,5,10,.7);padding:40px 0 56px}
.wm-footer-in{display:grid;grid-template-columns:auto 1fr auto;gap:32px;align-items:center}
.wm-footer-brand{display:flex;align-items:center;gap:11px}
.wm-footer-brand div{display:flex;flex-direction:column;line-height:1.3}
.wm-footer-brand strong{font-size:14.5px;font-weight:800}
.wm-footer-brand span{font-size:11.5px;color:var(--dim)}
.wm-footer-legal{font-size:11.5px;color:var(--dim);line-height:1.75}
.wm-footer-links{display:flex;flex-wrap:wrap;gap:18px;font-size:12.5px;color:var(--muted)}
.wm-footer-links a{transition:color .25s}
.wm-footer-links a:hover{color:#fff}

/* ---------- keyframes ---------- */
@keyframes wm-grid-pan{0%{transform:translate3d(0,0,0)}100%{transform:translate3d(76px,76px,0)}}
@keyframes wm-float1{0%{transform:translate3d(0,0,0) scale(1)}100%{transform:translate3d(70px,50px,0) scale(1.12)}}
@keyframes wm-float2{0%{transform:translate3d(0,0,0) scale(1)}100%{transform:translate3d(-60px,70px,0) scale(1.16)}}
@keyframes wm-float3{0%{transform:translate3d(0,0,0) scale(1)}100%{transform:translate3d(40px,-60px,0) scale(1.1)}}
@keyframes wm-pulse{0%{box-shadow:0 0 0 0 rgba(60,224,192,.6)}70%{box-shadow:0 0 0 7px rgba(60,224,192,0)}100%{box-shadow:0 0 0 0 rgba(60,224,192,0)}}
@keyframes wm-blink{0%,49%{opacity:1}50%,100%{opacity:0}}
@keyframes wm-line-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes wm-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes wm-scroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes wm-sweep{0%{left:-6%}100%{left:100%}}

/* ---------- responsive ---------- */
@media (max-width:1040px){
  .wm-hero-in{grid-template-columns:1fr;gap:44px}
  .wm-hero{padding-top:76px}
  .wm-lead{max-width:none}
  .wm-float-b{left:auto;right:0;top:-18px}
}
@media (max-width:920px){
  .wm-nav-links{display:none}
  .wm-contact{grid-template-columns:1fr;gap:34px;padding:40px 32px}
  .wm-biz{border-left:0;padding-left:0;border-top:1px solid rgba(255,255,255,.1);padding-top:14px}
  .wm-flow{grid-template-columns:repeat(3,1fr);gap:22px 8px}
  .wm-flow-line{display:none}
  .wm-footer-in{grid-template-columns:1fr;gap:22px}
}
@media (max-width:760px){
  .wm-wrap{padding:0 20px}
  .wm-caps,.wm-prods{grid-template-columns:1fr}
  .wm-stats{grid-template-columns:1fr 1fr}
  .wm-stat{border-right:0;border-bottom:1px solid var(--line)}
  .wm-stat:nth-child(odd){border-right:1px solid var(--line)}
  .wm-stat:nth-child(3),.wm-stat:nth-child(4){border-bottom:0}
  .wm-sec{padding:76px 0}
  .wm-h1{letter-spacing:-.035em}
  .wm-term{font-size:11.5px}
  .wm-term-body{min-height:286px;padding:16px 14px 20px}
  .wm-t-line{height:23px}
  .wm-float{display:none}
  .wm-stat-n{font-size:32px}
  .wm-stat-text{font-size:26px}
  .wm-cap{padding:26px 22px}
  .wm-prod-body{padding:22px 20px 24px}
  .wm-contact{padding:34px 22px}
  .wm-biz > div{grid-template-columns:88px 1fr;gap:10px;font-size:13px}
  .wm-footer-links{gap:14px}
}
@media (max-width:360px){
  .wm-stats{grid-template-columns:1fr}
  .wm-stat{border-right:0!important;border-bottom:1px solid var(--line)!important}
  .wm-stat:last-child{border-bottom:0!important}
  .wm-btn{padding:13px 18px;font-size:14px}
}
@media (max-width:430px){
  .wm-btn{padding:13px 18px;font-size:14px}
  .wm-stat{padding:22px 20px 20px}
  .wm-stat-n{font-size:34px}
  .wm-stat-text{font-size:26px}
  .wm-stat p{font-size:12.5px}
}
@media (prefers-reduced-motion:reduce){
  .wm-root *,.wm-root *::before,.wm-root *::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;transition-delay:0ms!important}
  .wm-reveal{opacity:1!important;transform:none!important;filter:none!important}
}

/* 실사 중심 회사 소개 화면 */
.wm-bg{display:none}
.wm-nav{background:rgba(10,23,20,.94)}
.wm-logo-mark{background:#d7f5b0;color:#14221b;border-radius:4px;box-shadow:none}
.wm-btn{background:#d7f5b0;color:#14221b;box-shadow:none;border-radius:4px}
.wm-btn-ghost{background:rgba(10,20,18,.3);color:#fff;border:1px solid rgba(255,255,255,.7)}
.wm-hero{min-height:calc(100svh - 70px);display:flex;align-items:center;padding:100px 0 110px;background:linear-gradient(90deg,rgba(5,15,15,.88),rgba(5,15,15,.38)),linear-gradient(0deg,rgba(4,13,12,.65),transparent 48%),url('https://images.unsplash.com/photo-1606857521015-7f9fcf423740?fm=jpg&q=80&w=2000') center/cover no-repeat}
.wm-hero-in{display:block}
.wm-hero-copy{max-width:710px}
.wm-badge{border:0;padding:0;background:none;color:#d7f5b0;letter-spacing:.08em}
.wm-h1{font-size:clamp(2.7rem,6.6vw,5.8rem);line-height:1.16;letter-spacing:-.065em}
.wm-grad{background:none;color:#d7f5b0;-webkit-text-fill-color:#d7f5b0}
.wm-lead{color:#f2f5ef;font-size:18px;max-width:570px}
.wm-micro,.wm-micro a{color:#e7eee8}
.wm-stats-sec{background:#111c19;padding:34px 0}
#capabilities{background:#f2f2eb;color:#19251e}
#capabilities .wm-eyebrow{color:#4f7059}
#capabilities .wm-grad-soft{background:none;color:#506b58;-webkit-text-fill-color:#506b58}
#capabilities .wm-sec-desc,#capabilities .wm-cap-desc{color:#536159}
#capabilities .wm-caps{gap:1px;background:#cdd5cb}
#capabilities .wm-cap{background:#f2f2eb;border:0;border-radius:0;box-shadow:none}
#capabilities .wm-cap-sub{color:#687c6e}
#capabilities .wm-cap-ico{background:#e0e9db;color:#456950;border-color:#cbd8c8;box-shadow:none}
#capabilities .wm-cap-num{color:rgba(28,55,37,.08)}
#capabilities .wm-chips li{background:#e9eee6;border-color:#d0dacf;color:#425e4a}
@media(max-width:760px){.wm-hero{min-height:calc(90svh - 70px);padding:80px 0}.wm-lead{font-size:16px}.wm-h1{font-size:clamp(2.3rem,10vw,3.3rem)}}

.wm-root a.wm-btn{color:#14221b}
.wm-root a.wm-btn-ghost{color:#fff}
.wm-photo-credit{position:absolute;right:28px;bottom:18px;font-size:11px;color:#fff;background:rgba(0,0,0,.55);padding:3px 7px;border-radius:3px}
`;
