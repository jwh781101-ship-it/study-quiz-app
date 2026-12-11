import { createClient } from '@supabase/supabase-js';
import { hashReportToken, validReportToken } from '../../lib/report-token';
import { weeklyReport, reportLinkStatus } from '../../lib/report';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: '주간 학습 리포트 | AI시험도우미',
  robots: { index: false, follow: false },
};

const won = value => Number(value || 0).toLocaleString('ko-KR');
const pct = value => Number(value || 0) + '%';
const delta = value => (value > 0 ? '+' + value : String(value));

const page = { maxWidth: 720, margin: '0 auto', padding: '40px 20px 80px', fontFamily: "'Noto Sans KR','Apple SD Gothic Neo',system-ui,sans-serif", color: '#172438', lineHeight: 1.7 };
const card = { background: '#fff', border: '1px solid #dce3ec', borderRadius: 18, padding: '18px 20px', marginBottom: 14 };
const metric = { flex: 1, minWidth: 120, background: '#f8fafc', border: '1px solid #e3e8f4', borderRadius: 14, padding: '14px 16px' };
const note = { color: '#66748a', fontSize: 13, margin: '0 0 8px' };

async function load(token) {
  if (!validReportToken(token)) return { state: 'notfound' };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { state: 'unconfigured' };
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const hash = hashReportToken(token);
  let row;
  try {
    const { data, error } = await supabase.from('report_tokens').select('user_id,expires_at,revoked_at').eq('token_hash', hash).maybeSingle();
    if (error) return { state: 'unavailable' };
    row = data;
  } catch {
    return { state: 'unavailable' };
  }
  const status = reportLinkStatus(row);
  if (status !== 'active') return { state: status };
  try { await supabase.from('report_tokens').update({ last_viewed_at: new Date().toISOString() }).eq('token_hash', hash); } catch {}
  const { data: study, error: studyError } = await supabase.from('user_study_data').select('study_stats,wrong_notes').eq('user_id', row.user_id).maybeSingle();
  if (studyError) return { state: 'unavailable' };
  return { state: 'ok', report: weeklyReport(study?.study_stats, Array.isArray(study?.wrong_notes) ? study.wrong_notes : []) };
}

const MESSAGES = {
  notfound: '이 리포트 주소를 찾을 수 없어요. 학생이 새 링크를 만들면 이전 주소는 사용할 수 없어요.',
  revoked: '학생이 이 리포트 링크를 폐기했어요. 새 링크를 받아 주세요.',
  expired: '이 리포트 링크의 기간이 끝났어요. 학생에게 새 링크를 요청해 주세요.',
  unavailable: '리포트를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.',
  unconfigured: '리포트 저장소가 준비되지 않았어요.',
};

export default async function ReportPage({ params }) {
  const { token } = await params;
  const result = await load(token);

  if (result.state !== 'ok') {
    return (
      <main style={page}>
        <h1 style={{ fontSize: 22, fontWeight: 900, margin: '0 0 10px' }}>주간 학습 리포트</h1>
        <div style={card}><p style={{ margin: 0, color: '#526174', fontSize: 14 }}>{MESSAGES[result.state] || MESSAGES.unavailable}</p></div>
        <p style={{ ...note, marginTop: 18 }}>AI시험도우미 · 워니메이커스</p>
      </main>
    );
  }

  const report = result.report;
  const { current, previous, delta: change, weakUnits, topWrongSubjects } = report;
  const period = report.range.start + ' ~ ' + report.range.end;

  return (
    <main style={page}>
      <p style={{ margin: '0 0 6px', color: '#334e7d', fontWeight: 800, fontSize: 13 }}>AI시험도우미 · 학부모 리포트</p>
      <h1 style={{ fontSize: 24, fontWeight: 900, margin: '0 0 4px' }}>이번 주 학습 리포트</h1>
      <p style={{ ...note, marginBottom: 20 }}>{period} · 읽기 전용 페이지예요. 학생이 링크를 폐기하면 볼 수 없어요.</p>

      {!report.hasData && (
        <div style={card}>
          <p style={{ margin: 0, fontSize: 14, color: '#526174' }}>이번 주에는 아직 기록이 없어요. 문제를 풀고 채점하면 다음 리포트에 쌓여요.</p>
        </div>
      )}

      <section style={card}>
        <b style={{ fontSize: 15 }}>이번 주 학습량</b>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
          <div style={metric}><p style={{ ...note, margin: 0 }}>문제 수</p><p style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>{current.questions}개</p><p style={{ ...note, margin: '2px 0 0' }}>지난주 {previous.questions}개 ({delta(change.questions)})</p></div>
          <div style={metric}><p style={{ ...note, margin: 0 }}>정답률</p><p style={{ margin: 0, fontSize: 20, fontWeight: 900, color: current.accuracy >= 80 ? '#17665f' : current.accuracy >= 60 ? '#b45309' : '#b91c1c' }}>{pct(current.accuracy)}</p><p style={{ ...note, margin: '2px 0 0' }}>지난주 {pct(previous.accuracy)} ({delta(change.accuracy)}%p)</p></div>
          <div style={metric}><p style={{ ...note, margin: 0 }}>공부한 날</p><p style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>{current.days}일</p><p style={{ ...note, margin: '2px 0 0' }}>지난주 {previous.days}일</p></div>
          <div style={metric}><p style={{ ...note, margin: 0 }}>학습 세트</p><p style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>{current.quiz}회</p><p style={{ ...note, margin: '2px 0 0' }}>지난주 {previous.quiz}회</p></div>
        </div>
      </section>

      <section style={card}>
        <b style={{ fontSize: 15 }}>더 볼 단원</b>
        {weakUnits.length === 0
          ? <p style={{ ...note, marginTop: 10 }}>정답률이 낮은 단원이 아직 없어요.</p>
          : <ul style={{ margin: '10px 0 0', paddingLeft: 18 }}>
              {weakUnits.map(item => <li key={item.subject + '|' + item.unit} style={{ fontSize: 14, marginBottom: 6 }}>{item.unit || item.subject} · 정답률 {pct(item.accuracy)} ({item.correct}/{item.total}문제)</li>)}
            </ul>}
      </section>

      <section style={card}>
        <b style={{ fontSize: 15 }}>오답이 많은 과목</b>
        {topWrongSubjects.length === 0
          ? <p style={{ ...note, marginTop: 10 }}>보관 중인 오답이 없어요.</p>
          : <ul style={{ margin: '10px 0 0', paddingLeft: 18 }}>
              {topWrongSubjects.map(item => <li key={item.subject} style={{ fontSize: 14, marginBottom: 6 }}>{item.subject} · 오답 {won(item.count)}개</li>)}
            </ul>}
      </section>

      <p style={{ ...note, marginTop: 20 }}>이 리포트는 학생 계정에 저장된 학습 기록으로 자동으로 만들어져요. AI 채점 결과는 참고 자료이니 교재와 함께 확인해 주세요.</p>
      <p style={note}>AI시험도우미 · 워니메이커스(대표 정원희) · 사업자등록번호 414-05-69130</p>
    </main>
  );
}
