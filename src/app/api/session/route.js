import { createClient } from '@supabase/supabase-js';
import { requireUser, readJson, checkOrigin, NO_STORE, studyErrorResponse, StudyError } from '../../lib/study-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 로그인 유지 보강: 기기 저장소(localStorage)가 지워져도 로그인이 이어지도록, 로그인할 때마다 갱신용 열쇠(refresh token)를
// 서버가 HttpOnly 쿠키로 한 벌 더 보관한다. 쿠키는 스크립트가 읽을 수 없고 60일 동안 쓸 때마다 연장된다.
// 로그아웃·회원탈퇴 때는 쿠키를 지운다.
const COOKIE = 'aistudy_rt';
const MAX_AGE = 60 * 24 * 60 * 60;

function cookie(request, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  return COOKIE + '=' + encodeURIComponent(value) + '; Path=/api/session; Max-Age=' + maxAge + '; HttpOnly; SameSite=Strict' + (secure ? '; Secure' : '');
}

function readCookie(request) {
  const raw = request.headers.get('cookie') || '';
  const hit = raw.split(/;\s*/).find(part => part.startsWith(COOKIE + '='));
  if (!hit) return '';
  try { return decodeURIComponent(hit.slice(COOKIE.length + 1)); } catch { return ''; }
}

function requireSameOrigin(request) {
  checkOrigin(request);
  if (!request.headers.get('origin')) throw new StudyError('허용되지 않은 요청입니다.', 403);
}

function json(request, body, setCookie) {
  const headers = new Headers(NO_STORE);
  if (setCookie) headers.append('Set-Cookie', setCookie);
  return Response.json(body, { headers });
}

export async function POST(request) {
  try {
    requireSameOrigin(request);
    const body = await readJson(request, 20 * 1024);
    if (body.action === 'save') {
      // 본인 확인(액세스 토큰) 뒤에만 보관한다.
      await requireUser(request);
      const token = typeof body.refresh_token === 'string' ? body.refresh_token : '';
      if (!token || token.length > 2000) throw new StudyError('저장할 로그인 정보가 올바르지 않습니다.', 400);
      return json(request, { ok: true }, cookie(request, token, MAX_AGE));
    }
    if (body.action === 'restore') {
      const token = readCookie(request);
      if (!token) return json(request, { session: null });
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new StudyError('로그인 설정이 없습니다.', 503);
      const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await client.auth.refreshSession({ refresh_token: token });
      const session = data?.session;
      if (error || !session?.access_token || !session?.refresh_token) {
        // 만료·폐기된 열쇠면 쿠키를 지운다. 일시적인 서버 오류(5xx)는 그대로 두어 다음에 다시 시도한다.
        const permanent = !error || !error.status || error.status < 500;
        return json(request, { session: null }, permanent ? cookie(request, '', 0) : undefined);
      }
      return json(request, { session: { access_token: session.access_token, refresh_token: session.refresh_token } }, cookie(request, session.refresh_token, MAX_AGE));
    }
    throw new StudyError('요청 형식이 올바르지 않습니다.', 400);
  } catch (error) {
    return studyErrorResponse(error);
  }
}

export async function DELETE(request) {
  try {
    requireSameOrigin(request);
    return json(request, { ok: true }, cookie(request, '', 0));
  } catch (error) {
    return studyErrorResponse(error);
  }
}

export async function GET() {
  return Response.json({ error: '지원하지 않는 요청입니다.' }, { status: 405, headers: NO_STORE });
}
