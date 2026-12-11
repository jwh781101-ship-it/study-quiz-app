import { serverClient, checkOrigin, readJson, NO_STORE, studyErrorResponse, StudyError, isMissingRelation } from '../../../lib/study-store';
import { checkUsername, checkPassword, normalizeUsername, usernameToEmail, checkEmail, normalizeEmail } from '../../../lib/account-id';
import { CONSENT_VERSION } from '../../../lib/purchase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 이메일 없이 만드는 '아이디 + 비밀번호' 계정. 메일 인증이 없으므로 서버가 확인된 계정으로 만들고,
// 브라우저는 이어서 signInWithPassword 로 로그인한다. 실제 이메일 주소는 받지 않는다.
// (확인되지 않은 이메일로 만든 계정이 같은 주소의 구글 계정과 합쳐지는 일을 막기 위해서다.)
// 대신 복구용 이메일(선택)과 만 14세 미만 보호자 동의(필수)를 함께 받아 기록한다.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 8;
const attempts = new Map();

function limited(request) {
  const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  for (const [key, entry] of attempts) if (now - entry.start > WINDOW_MS) attempts.delete(key);
  const entry = attempts.get(ip) || { start: now, count: 0 };
  entry.count++;
  attempts.set(ip, entry);
  return entry.count > MAX_PER_WINDOW;
}

// 가입 직후 동의 기록과 복구용 이메일을 남긴다. 표가 아직 없어도 가입은 막지 않는다(메타데이터에 항상 남는다).
async function recordSignup(supabase, user, { recoveryEmail, under14, guardianConsent }) {
  const at = new Date().toISOString();
  const metadata = {
    login_type: 'id',
    username: String(user?.user_metadata?.username || ''),
    consent_version: CONSENT_VERSION,
    consent_at: at,
    under14: under14 === true,
    guardian_consent: guardianConsent === true,
    ...(recoveryEmail ? { recovery_email: recoveryEmail } : {}),
  };
  try { await supabase.auth.admin.updateUserById(user.id, { user_metadata: metadata }); } catch {}
  try {
    await supabase.from('profiles').upsert({
      id: user.id,
      ...(recoveryEmail ? { recovery_email: recoveryEmail } : {}),
      updated_at: at,
    }, { onConflict: 'id' });
  } catch {}
  const rows = [
    { user_id: user.id, item: 'terms', version: CONSENT_VERSION, method: 'signup', under14: under14 === true },
    { user_id: user.id, item: 'privacy', version: CONSENT_VERSION, method: 'signup', under14: under14 === true },
    ...(under14 === true ? [{ user_id: user.id, item: 'guardian_under14', version: CONSENT_VERSION, method: 'signup', under14: true }] : []),
  ];
  try {
    const { error } = await supabase.from('consents').insert(rows);
    if (error && !isMissingRelation(error, 'consents')) console.error('consent insert failed', error.code || error.message);
  } catch {}
}

export async function POST(request) {
  try {
    checkOrigin(request);
    if (limited(request)) throw new StudyError('가입 시도가 너무 많아요. 잠시 후 다시 시도해 주세요.', 429);
    const body = await readJson(request, 4 * 1024);
    const username = normalizeUsername(body.username);
    const nameProblem = checkUsername(username);
    if (nameProblem) throw new StudyError(nameProblem, 400);
    const passwordProblem = checkPassword(body.password, username);
    if (passwordProblem) throw new StudyError(passwordProblem, 400);

    // 복구용 이메일은 선택이지만, 넣을 때는 실제 주소 형식이어야 한다.
    const recoveryEmail = typeof body.recoveryEmail === 'string' && body.recoveryEmail.trim() ? normalizeEmail(body.recoveryEmail) : '';
    if (recoveryEmail) {
      const emailProblem = checkEmail(recoveryEmail);
      if (emailProblem) throw new StudyError('복구용 이메일 주소를 다시 확인해 주세요.', 400);
    }
    const under14 = body.under14 === true;
    const guardianConsent = body.guardianConsent === true;
    if (under14 && !guardianConsent) throw new StudyError('만 14세 미만은 보호자(법정대리인) 동의가 있어야 가입할 수 있어요.', 400);

    const supabase = serverClient();
    const { data, error } = await supabase.auth.admin.createUser({
      email: usernameToEmail(username),
      password: body.password,
      email_confirm: true,
      user_metadata: { login_type: 'id', username },
    });
    if (error) {
      if (error.code === 'email_exists' || error.code === 'user_already_exists' || /already (been )?registered|already exists/i.test(error.message || '')) {
        throw new StudyError('이미 사용 중인 아이디예요. 다른 아이디를 입력해 주세요.', 409);
      }
      if (error.code === 'weak_password') throw new StudyError('비밀번호가 너무 쉬워요. 더 복잡하게 만들어 주세요.', 400);
      console.error('id signup error', error.code || error.message);
      throw new StudyError('가입하지 못했어요. 잠시 후 다시 시도해 주세요.', 502);
    }
    if (data?.user?.id) await recordSignup(supabase, data.user, { recoveryEmail, under14, guardianConsent });
    return Response.json({ ok: true, recoveryEmail: recoveryEmail || null }, { status: 201, headers: NO_STORE });
  } catch (error) {
    return studyErrorResponse(error);
  }
}

export async function GET() {
  return Response.json({ error: '가입은 POST 요청으로만 할 수 있습니다.' }, { status: 405, headers: NO_STORE });
}
