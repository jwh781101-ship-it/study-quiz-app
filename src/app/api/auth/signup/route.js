import { serverClient, checkOrigin, readJson, NO_STORE, studyErrorResponse, StudyError } from '../../../lib/study-store';
import { checkUsername, checkPassword, normalizeUsername, usernameToEmail } from '../../../lib/account-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 이메일 없이 만드는 '아이디 + 비밀번호' 계정. 메일 인증이 없으므로 서버가 확인된 계정으로 만들고,
// 브라우저는 이어서 signInWithPassword 로 로그인한다. 실제 이메일 주소는 받지 않는다.
// (확인되지 않은 이메일로 만든 계정이 같은 주소의 구글 계정과 합쳐지는 일을 막기 위해서다.)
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

    const supabase = serverClient();
    const { error } = await supabase.auth.admin.createUser({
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
    return Response.json({ ok: true }, { status: 201, headers: NO_STORE });
  } catch (error) {
    return studyErrorResponse(error);
  }
}

export async function GET() {
  return Response.json({ error: '가입은 POST 요청으로만 할 수 있습니다.' }, { status: 405, headers: NO_STORE });
}
