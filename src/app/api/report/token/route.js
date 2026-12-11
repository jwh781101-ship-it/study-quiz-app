import { requireUser, isMissingRelation, checkOrigin, NO_STORE, studyErrorResponse, StudyError } from '../../../lib/study-store';
import { newReportToken, hashReportToken } from '../../../lib/report-token';
import { DEFAULT_REPORT_EXPIRY_DAYS } from '../../../lib/report';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const missing = () => new StudyError('부모 리포트 저장소가 아직 준비되지 않았어요. 서버 설정이 끝나면 다시 시도해 주세요.', 503);

async function activeToken(supabase, userId) {
  const { data, error } = await supabase.from('report_tokens')
    .select('created_at,expires_at,last_viewed_at,revoked_at')
    .eq('user_id', userId).is('revoked_at', null).gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data || null;
}

// 지금 살아 있는 리포트 링크가 있는지만 알려 준다. 링크 자체(토큰)는 저장하지 않으므로 다시 보여 줄 수 없다.
export async function GET(request) {
  try {
    const { supabase, user } = await requireUser(request);
    try {
      const token = await activeToken(supabase, user.id);
      return Response.json({ available: true, active: !!token, createdAt: token?.created_at || null, expiresAt: token?.expires_at || null, lastViewedAt: token?.last_viewed_at || null }, { headers: NO_STORE });
    } catch (error) {
      if (isMissingRelation(error, 'report_tokens')) return Response.json({ available: false, active: false }, { headers: NO_STORE });
      throw error;
    }
  } catch (error) {
    return studyErrorResponse(error);
  }
}

// 새 링크를 발급하고 이전 링크를 폐기한다(재발급 = 이전 링크 무효화). 토큰 원문은 이 응답에서만 보인다.
export async function POST(request) {
  try {
    checkOrigin(request);
    const { supabase, user } = await requireUser(request);
    const now = new Date();
    const expires = new Date(now.getTime() + DEFAULT_REPORT_EXPIRY_DAYS * 86400000);
    const token = newReportToken();
    try {
      await supabase.from('report_tokens').update({ revoked_at: now.toISOString() }).eq('user_id', user.id).is('revoked_at', null);
      const { error } = await supabase.from('report_tokens').insert({ user_id: user.id, token_hash: hashReportToken(token), expires_at: expires.toISOString() });
      if (error) throw error;
    } catch (error) {
      if (isMissingRelation(error, 'report_tokens')) throw missing();
      throw error;
    }
    const origin = request.headers.get('origin') || new URL(request.url).origin;
    return Response.json({ ok: true, url: origin + '/report/' + token, expiresAt: expires.toISOString() }, { status: 201, headers: NO_STORE });
  } catch (error) {
    return studyErrorResponse(error);
  }
}

// 리포트 링크 폐기.
export async function DELETE(request) {
  try {
    checkOrigin(request);
    const { supabase, user } = await requireUser(request);
    try {
      const { error } = await supabase.from('report_tokens').update({ revoked_at: new Date().toISOString() }).eq('user_id', user.id).is('revoked_at', null);
      if (error) throw error;
    } catch (error) {
      if (isMissingRelation(error, 'report_tokens')) throw missing();
      throw error;
    }
    return Response.json({ ok: true, revoked: true }, { headers: NO_STORE });
  } catch (error) {
    return studyErrorResponse(error);
  }
}
