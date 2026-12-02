export const metadata = {
  title: '회사 소개 | 워니메이커스',
  description:
    '워니메이커스(WonyMakers)는 학습과 요리처럼 매일 반복되는 일을 AI로 더 쉽게 만드는 소프트웨어를 기획·개발·운영하는 1인 소프트웨어 개발사입니다.',
  alternates: { canonical: 'https://aitestu.com/company' },
};

const s = {
  page: {
    minHeight: '100vh',
    background: '#ffffff',
    color: '#14181d',
    fontFamily: "'Noto Sans KR','Apple SD Gothic Neo',-apple-system,BlinkMacSystemFont,system-ui,sans-serif",
    lineHeight: 1.68,
    wordBreak: 'keep-all',
  },
  header: { borderBottom: '1px solid #e3e6ec' },
  headerIn: { maxWidth: 880, margin: '0 auto', padding: '0 24px', height: 68, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  logo: { fontWeight: 800, fontSize: 18, letterSpacing: '-0.01em', textDecoration: 'none', color: '#14181d' },
  logoSpan: { color: '#1c5cd6' },
  headerLinks: { display: 'flex', gap: 18, fontSize: 14 },
  headerLink: { color: '#5b6472', textDecoration: 'none' },
  hero: { maxWidth: 880, margin: '0 auto', padding: '64px 24px 48px' },
  kicker: { display: 'inline-block', fontSize: 13, color: '#1c5cd6', background: '#eef3fe', borderRadius: 999, padding: '5px 12px', marginBottom: 18 },
  h1: { fontSize: 34, lineHeight: 1.35, letterSpacing: '-0.02em', margin: '0 0 18px', fontWeight: 800 },
  lead: { margin: 0, color: '#5b6472', fontSize: 16, maxWidth: 640 },
  section: { borderTop: '1px solid #e3e6ec' },
  sectionIn: { maxWidth: 880, margin: '0 auto', padding: '44px 24px' },
  h2: { fontSize: 13, letterSpacing: '0.14em', color: '#5b6472', fontWeight: 700, margin: '0 0 22px' },
  h3: { fontSize: 17, fontWeight: 800, margin: '0 0 8px', letterSpacing: '-0.01em' },
  p: { margin: '0 0 12px', fontSize: 15, color: '#2b323c' },
  rows: { display: 'grid', gap: 14, margin: 0 },
  row: { display: 'grid', gridTemplateColumns: '132px 1fr', gap: 16, fontSize: 15 },
  dt: { color: '#5b6472', margin: 0 },
  dd: { margin: 0 },
  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 },
  card: { border: '1px solid #e3e6ec', borderRadius: 14, padding: 22, background: '#f7f9fc' },
  cardP: { margin: '0 0 14px', color: '#5b6472', fontSize: 14 },
  cardA: { fontSize: 14, color: '#1c5cd6', textDecoration: 'none', fontWeight: 700 },
  points: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 },
  point: { border: '1px solid #e3e6ec', borderRadius: 14, padding: 20 },
  pointB: { display: 'block', fontSize: 15, fontWeight: 800, marginBottom: 6 },
  pointS: { fontSize: 14, color: '#5b6472' },
  contactBox: { border: '1px solid #dfe6f5', background: '#f4f7fe', borderRadius: 14, padding: '22px 24px', fontSize: 15 },
  mail: { color: '#1c5cd6', fontWeight: 800, textDecoration: 'none' },
  footer: { borderTop: '1px solid #e3e6ec', padding: '26px 24px 48px', color: '#5b6472', fontSize: 13 },
  footerIn: { maxWidth: 880, margin: '0 auto', display: 'flex', flexWrap: 'wrap', gap: '8px 18px', justifyContent: 'space-between' },
  footerLinks: { display: 'flex', flexWrap: 'wrap', gap: 14 },
  footerA: { color: '#5b6472', textDecoration: 'none' },
};

export default function CompanyPage() {
  return (
    <div style={s.page}>
      <style>{`
        .co-nav a:hover{color:#14181d}
        .co-card a:hover{text-decoration:underline}
        @media (max-width:640px){
          .co-row{grid-template-columns:1fr!important;gap:2px!important}
          .co-grid2{grid-template-columns:1fr!important}
          .co-points{grid-template-columns:1fr!important}
          .co-h1{font-size:27px!important}
        }
      `}</style>

      <header style={s.header}>
        <div style={s.headerIn}>
          <a href="/" style={s.logo}>워니<span style={s.logoSpan}>메이커스</span></a>
          <nav className="co-nav" style={s.headerLinks}>
            <a href="/company" style={{ ...s.headerLink, color: '#14181d', fontWeight: 700 }}>회사 소개</a>
            <a href="/company#products" style={s.headerLink}>제품</a>
            <a href="#contact" style={s.headerLink}>문의</a>
          </nav>
        </div>
      </header>

      <div style={s.hero}>
        <span style={s.kicker}>AI 기반 소프트웨어 개발</span>
        <h1 className="co-h1" style={s.h1}>매일 반복되는 번거로운 일을,<br />AI로 조금 더 가볍게.</h1>
        <p style={s.lead}>
          워니메이커스는 학습과 요리처럼 누구나 매일 마주치는 일을 AI로 줄여 주는 웹 서비스를 직접 만들고 운영하는
          소프트웨어 개발사입니다. 기획부터 개발, 배포, 운영까지 한 사람이 끝까지 맡습니다.
        </p>
      </div>

      <section style={s.section} id="about">
        <div style={s.sectionIn}>
          <h2 style={s.h2}>회사 정보</h2>
          <dl style={s.rows}>
            <div className="co-row" style={s.row}><dt style={s.dt}>회사명</dt><dd style={s.dd}>워니메이커스 (WonyMakers)</dd></div>
            <div className="co-row" style={s.row}><dt style={s.dt}>대표</dt><dd style={s.dd}>정원희</dd></div>
            <div className="co-row" style={s.row}><dt style={s.dt}>사업자 구분</dt><dd style={s.dd}>개인사업자 · 2026년 12월 사업자등록</dd></div>
            <div className="co-row" style={s.row}><dt style={s.dt}>주요 업종</dt><dd style={s.dd}>응용 소프트웨어 개발 및 공급업</dd></div>
            <div className="co-row" style={s.row}><dt style={s.dt}>소재지</dt><dd style={s.dd}>경기도 하남시</dd></div>
            <div className="co-row" style={s.row}><dt style={s.dt}>문의</dt><dd style={s.dd}><a href="mailto:hello@aitestu.com" style={s.mail}>hello@aitestu.com</a></dd></div>
          </dl>
        </div>
      </section>

      <section style={s.section} id="products">
        <div style={s.sectionIn}>
          <h2 style={s.h2}>제품</h2>
          <div className="co-grid2" style={s.grid2}>
            <div className="co-card" style={s.card}>
              <h3 style={s.h3}>AI시험도우미</h3>
              <p style={s.cardP}>
                학습 자료를 사진으로 찍거나 붙여 넣으면 맞춤 문제를 만들어 주고, 풀이와 사진 채점까지 이어지는 학습 서비스입니다.
                학생이 혼자서도 문제를 만들고 복습할 수 있게 돕습니다.
              </p>
              <a href="https://aitestu.com" style={s.cardA}>aitestu.com 바로가기 →</a>
            </div>
            <div className="co-card" style={s.card}>
              <h3 style={s.h3}>링크레시피</h3>
              <p style={s.cardP}>
                요리 영상이나 레시피 링크를 넣으면 재료와 조리 순서를 정리해 주고, 가지고 있는 재료로 만들 수 있는 요리를 추천하는 서비스입니다.
              </p>
              <a href="https://linkrecipe-production.up.railway.app" style={s.cardA}>링크레시피 바로가기 →</a>
            </div>
          </div>
        </div>
      </section>

      <section style={s.section} id="how">
        <div style={s.sectionIn}>
          <h2 style={s.h2}>만드는 방식</h2>
          <div className="co-points" style={s.points}>
            <div style={s.point}>
              <span style={s.pointB}>직접 기획하고 만듭니다</span>
              <span style={s.pointS}>아이디어 정리, 화면 설계, 개발, 배포, 운영을 한 사람이 끝까지 맡아 책임집니다.</span>
            </div>
            <div style={s.point}>
              <span style={s.pointB}>AI를 도구로 씁니다</span>
              <span style={s.pointS}>생성형 AI(Gemini API)를 서비스 안에 연결해, 사용자가 직접 하기 번거로운 일을 줄입니다.</span>
            </div>
            <div style={s.point}>
              <span style={s.pointB}>작게 만들어 빠르게 고칩니다</span>
              <span style={s.pointS}>웹 애플리케이션으로 먼저 내놓고, 실제로 쓰는 사람의 이야기를 듣고 자주 고칩니다.</span>
            </div>
          </div>
        </div>
      </section>

      <section style={s.section} id="contact">
        <div style={s.sectionIn}>
          <h2 style={s.h2}>문의</h2>
          <div style={s.contactBox}>
            제품 이용, 제휴, 그 밖의 문의는 아래 주소로 보내 주세요.<br />
            <a href="mailto:hello@aitestu.com" style={s.mail}>hello@aitestu.com</a>
            <div style={{ marginTop: 10, fontSize: 14, color: '#5b6472' }}>영업일 기준 1~2일 안에 답장드립니다.</div>
          </div>
        </div>
      </section>

      <footer style={s.footer}>
        <div style={s.footerIn}>
          <div>© 2026 워니메이커스 · 대표 정원희 · 경기도 하남시</div>
          <div style={s.footerLinks}>
            <a href="/" style={s.footerA}>AI시험도우미</a>
            <a href="/privacy" style={s.footerA}>개인정보처리방침</a>
            <a href="/terms" style={s.footerA}>이용약관</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
