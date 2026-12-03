import { requireUser, isMissingTable, checkOrigin, readJson, NO_STORE, studyErrorResponse } from '../../lib/study-store';
import { normalizeStudyRecord } from '../../lib/study-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLUMNS = 'wrong_notes,study_stats,mate_state,dday,extras,updated_at';

// 로그인한 사용자의 학습 기록을 돌려준다. 테이블이 아직 없으면 available:false 로 알리고
// 클라이언트가 기기 저장소만으로 계속 동작하게 한다.
// ?rev=<updated_at> 을 붙이면 서버 기록이 그대로일 때 본문 없이 unchanged:true 만 돌려준다(주기 확인용).
export async function GET(request) {
  try {
    const { supabase, user } = await requireUser(request);
    const rev = new URL(request.url).searchParams.get('rev');
    if (rev) {
      const { data: head, error: headError } = await supabase.from('user_study_data').select('updated_at').eq('user_id', user.id).maybeSingle();
      if (!headError && head && head.updated_at === rev) {
        return Response.json({ available: true, saved: true, unchanged: true, updated_at: head.updated_at }, { headers: NO_STORE });
      }
    }
    const { data, error } = await supabase.from('user_study_data').select(COLUMNS).eq('user_id', user.id).maybeSingle();
    if (error) {
      if (isMissingTable(error)) {
        return Response.json({ available: false, saved: false, data: normalizeStudyRecord(null), updated_at: null }, { headers: NO_STORE });
      }
      throw error;
    }
    return Response.json({ available: true, saved: true, data: normalizeStudyRecord(data), updated_at: data?.updated_at || null }, { headers: NO_STORE });
  } catch (error) {
    return studyErrorResponse(error);
  }
}

// 클라이언트가 보낸 학습 데이터를 검증·정규화해 본인 행에 upsert 한다.
// baseRev(이 기기가 마지막으로 받은 서버 updated_at)가 있고 서버 기록이 그 뒤에 바뀌었다면
// 다른 기기의 변경을 덮어쓰지 않도록 409 와 서버 기록을 돌려준다.
export async function PUT(request) {
  try {
    checkOrigin(request);
    const { supabase, user } = await requireUser(request);
    const body = await readJson(request, 3 * 1024 * 1024);
    const incoming = body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data : body;
    const record = normalizeStudyRecord(incoming);
    // extras 를 모르는 예전 화면이 보낸 요청은 서버의 카드·단어장·설정을 비우지 않도록 그 열을 건드리지 않는다.
    const hasExtras = !!incoming.extras && typeof incoming.extras === 'object' && !Array.isArray(incoming.extras);
    if (Object.prototype.hasOwnProperty.call(body, 'baseRev')) {
      const { data: current, error: currentError } = await supabase.from('user_study_data').select(COLUMNS).eq('user_id', user.id).maybeSingle();
      if (currentError) {
        if (isMissingTable(currentError)) return Response.json({ available: false, saved: false, data: record }, { headers: NO_STORE });
        throw currentError;
      }
      if (current && current.updated_at !== body.baseRev) {
        return Response.json({ available: true, saved: false, conflict: true, data: normalizeStudyRecord(current), updated_at: current.updated_at }, { status: 409, headers: NO_STORE });
      }
    }
    const { data: saved, error } = await supabase.from('user_study_data').upsert({
      user_id: user.id,
      wrong_notes: record.wrong_notes,
      study_stats: record.study_stats,
      mate_state: record.mate_state,
      dday: record.dday,
      ...(hasExtras ? { extras: record.extras } : {}),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' }).select('updated_at').single();
    if (error) {
      if (isMissingTable(error)) {
        return Response.json({ available: false, saved: false, data: record }, { headers: NO_STORE });
      }
      throw error;
    }
    return Response.json({ available: true, saved: true, data: record, updated_at: saved?.updated_at || null }, { headers: NO_STORE });
  } catch (error) {
    return studyErrorResponse(error);
  }
}

export async function POST() {
  return Response.json({ error: '학습 기록은 GET 또는 PUT으로만 다룰 수 있습니다.' }, { status: 405, headers: NO_STORE });
}
