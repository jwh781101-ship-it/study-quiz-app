import { serverClient, readJson, StudyError } from '../../lib/study-store';
import { checkUsername, checkPassword, normalizeUsername, usernameToEmail } from '../../lib/account-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 빠른 메모 앱(GitHub Pages)에서 쓰는 '아이디 + 비밀번호' 가입 경로.
// 학습앱 가입 경로와 같은 규칙으로 확인된 계정을 만들고, 브라우저는 이어서 로그인한다.
const ORIGINS = ['https://jwh781101-ship-it.github.io'];
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 8;
const attempts = new Map();
const cors = origin => ({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin', 'Cache-Control': 'no-store' });
const allowed = request => { const o = request.headers.get('origin'); return ORIGINS.includes(o) ? o : null; };
export async function OPTIONS(request) { const o = allowed(request); return new Response(null, { status: o ? 204 : 403, headers: o ? cors(o) : {} }); }

function limited(request) {
  const ip = (request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  for (const [key, entry] of attempts) if (now - entry.start > WINDOW_MS) attempts.delete(key);
  const entry = attempts.get(ip) || { start: now, count: 0 };
  entry.count++;
  attempts.set(ip, entry);
  return entry.count > MAX_PER_WINDOW;
}

export async function POST(request) {
  const origin = allowed(request);
  if (!origin) return Response.json({ error: '허용되지 않은 요청입니다.' }, { status: 403 });
  const headers = cors(origin);
  try {
    if (limited(request)) throw new StudyError('가입 시도가 너무 많아요. 잠시 후 다시 시도해 주세요.', 429);
    const body = await readJson(request, 4 * 1024);
    const username = normalizeUsername(body.username);
    const nameProblem = checkUsername(username);
    if (nameProblem) throw new StudyError(nameProblem, 400);
    const passwordProblem = checkPassword(body.password, username);
    if (passwordProblem) throw new StudyError(passwordProblem, 400);
    const supabase = serverClient();
    const { error } = await supabase.auth.admin.createUser({ email: usernameToEmail(username), password: body.password, email_confirm: true, user_metadata: { login_type: 'id', username, via: 'memo' } });
    if (error) {
      if (error.code === 'email_exists' || error.code === 'user_already_exists' || /already (been )?registered|already exists/i.test(error.message || '')) throw new StudyError('이미 사용 중인 아이디예요. 다른 아이디를 입력해 주세요.', 409);
      if (error.code === 'weak_password') throw new StudyError('비밀번호가 너무 쉬워요. 더 복잡하게 만들어 주세요.', 400);
      console.error('memo signup error', error.code || error.message);
      throw new StudyError('가입하지 못했어요. 잠시 후 다시 시도해 주세요.', 502);
    }
    return Response.json({ ok: true }, { status: 201, headers });
  } catch (error) {
    const known = error instanceof StudyError;
    if (!known) console.error('memo signup', error?.message);
    return Response.json({ error: known ? error.message : '가입하지 못했어요. 잠시 후 다시 시도해 주세요.' }, { status: known ? error.status : 500, headers });
  }
}
