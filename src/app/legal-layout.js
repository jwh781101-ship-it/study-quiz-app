const styles = {
  main: { maxWidth: 820, margin: '0 auto', padding: '48px 24px 96px', fontFamily: "'Noto Sans KR','Apple SD Gothic Neo',system-ui,sans-serif", color: '#172438', lineHeight: 1.85, wordBreak: 'keep-all' },
  top: { display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 28, fontSize: 14 },
  links: { display: 'flex', gap: 14, flexWrap: 'wrap' },
  title: { fontSize: 30, fontWeight: 900, letterSpacing: '-0.03em', margin: '0 0 8px' },
  updated: { color: '#66748a', fontSize: 13, margin: '0 0 28px' },
  nav: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 32 },
  navLink: { padding: '8px 12px', borderRadius: 10, background: '#f2f5f9', color: '#334e7d', fontSize: 13, fontWeight: 700, textDecoration: 'none' },
  h2: { fontSize: 18, fontWeight: 800, margin: '34px 0 10px', letterSpacing: '-0.02em' },
  h3: { fontSize: 15, fontWeight: 800, margin: '20px 0 6px' },
  p: { margin: '0 0 10px', fontSize: 14.5 },
  ul: { margin: '0 0 12px', paddingLeft: 20, fontSize: 14.5 },
  li: { margin: '0 0 6px' },
  note: { fontSize: 13, color: '#66748a', margin: '0 0 12px' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13, margin: '8px 0 16px' },
  th: { border: '1px solid #dce3ec', background: '#f6f8fb', padding: '8px 10px', textAlign: 'left', fontWeight: 800 },
  td: { border: '1px solid #dce3ec', padding: '8px 10px', verticalAlign: 'top' },
  box: { border: '1px solid #dce3ec', background: '#f8fafc', borderRadius: 14, padding: '16px 18px', fontSize: 14, margin: '18px 0' },
  placeholder: { color: '#b45309', fontWeight: 700 },
  footer: { marginTop: 40, paddingTop: 18, borderTop: '1px solid #e6ebf2', fontSize: 13, color: '#66748a' },
};

export default function LegalLayout({ title, updated, children }) {
  return (
    <main style={styles.main}>
      <div style={styles.top}>
        <a href="/" style={{ color: '#334e7d', fontWeight: 800, textDecoration: 'none' }}>← AI시험도우미 홈</a>
        <div style={styles.links}>
          <a href="/company" style={{ color: '#334e7d', textDecoration: 'none' }}>회사 소개</a>
          <a href="/privacy" style={{ color: '#334e7d', textDecoration: 'none' }}>개인정보처리방침</a>
          <a href="/terms" style={{ color: '#334e7d', textDecoration: 'none' }}>이용약관</a>
          <a href="/account/delete" style={{ color: '#334e7d', textDecoration: 'none' }}>계정 삭제</a>
        </div>
      </div>
      <h1 style={styles.title}>{title}</h1>
      <p style={styles.updated}>시행일 {updated}</p>
      {children}
      <div style={styles.footer}>
        AI시험도우미 · 워니메이커스(대표 정원희) · 사업자등록번호 414-05-69130 · 문의 <a href="mailto:jwh781101@gmail.com" style={{ color: '#334e7d' }}>jwh781101@gmail.com</a>
      </div>
    </main>
  );
}

export { styles };
