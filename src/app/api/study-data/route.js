import { requireUser, isMissingTable, checkOrigin, readJson, NO_STORE, studyErrorResponse } from '../../lib/study-store';
import { normalizeStudyRecord } from '../../lib/study-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLUMNS = 'wrong_notes,study_stats,mate_state,dday,updated_at';

// 로그인한 사용자의 학습 기록을 돌려준다. 테이블이 아직 없으면 available:false 로 알리고
// 클라이언트가 기기 저장소만으로 계속 동작하게 한다.
export async function GET(request) {
  try {
    const { supabase, user } = await requireUser(request);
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
export async function PUT(request) {
  try {
    checkOrigin(request);
    const { supabase, user } = await requireUser(request);
    const body = await readJson(request);
    const record = normalizeStudyRecord(body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data : body);
    const { error } = await supabase.from('user_study_data').upsert({
      user_id: user.id,
      wrong_notes: record.wrong_notes,
      study_stats: record.study_stats,
      mate_state: record.mate_state,
      dday: record.dday,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (error) {
      if (isMissingTable(error)) {
        return Response.json({ available: false, saved: false, data: record }, { headers: NO_STORE });
      }
      throw error;
    }
    return Response.json({ available: true, saved: true, data: record }, { headers: NO_STORE });
  } catch (error) {
    return studyErrorResponse(error);
  }
}

export async function POST() {
  return Response.json({ error: '학습 기록은 GET 또는 PUT으로만 다룰 수 있습니다.' }, { status: 405, headers: NO_STORE });
}
