import { requireUser, isMissingRelation, checkOrigin, NO_STORE, studyErrorResponse, StudyError } from '../../lib/study-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 회원탈퇴: 본인 확인 후 학습 기록과 프로필을 지우고 계정을 즉시 삭제한다.
// 되돌릴 수 없는 작업이므로 클라이언트에서 확인 절차를 거친 뒤에만 호출한다.
export async function DELETE(request) {
  try {
    checkOrigin(request);
    const { supabase, user } = await requireUser(request);

    const { error: dataError } = await supabase.from('user_study_data').delete().eq('user_id', user.id);
    if (dataError && !isMissingRelation(dataError, 'user_study_data')) throw dataError;

    const { error: profileError } = await supabase.from('profiles').delete().eq('id', user.id);
    if (profileError && !isMissingRelation(profileError, 'profiles')) throw profileError;

    const { error: accountError } = await supabase.auth.admin.deleteUser(user.id);
    if (accountError) throw new StudyError('계정을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.', 502);

    return Response.json({ ok: true, deleted: true }, { headers: NO_STORE });
  } catch (error) {
    return studyErrorResponse(error);
  }
}

export async function GET() {
  return Response.json({ error: '회원탈퇴는 DELETE 요청으로만 진행할 수 있습니다.' }, { status: 405, headers: NO_STORE });
}
