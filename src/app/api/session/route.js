import { createClient } from '@supabase/supabase-js';
import { requireUser, readJson, NO_STORE, studyErrorResponse, StudyError } from '../../lib/study-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 로그인 유지 보강: 기기 저장소(localStorage)가 지워져도 로그인이 이어지도록, 로그인할 때마다 갱신용 열쇠(refresh token)를
// 서버가 HttpOnly 쿠키로 한 벌 더 보관한다. 쿠키는 스크립트가 읽을 수 없고 180일 동안 쓸 때마다 연장된다.
// 로그아웃·회원탈퇴 때는 쿠키를 지운다.
const COOKIE = 'aistudy_rt';
const MAX_AGE = 180 * 24 * 60 * 60;

function cookie(request, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  return COOKIE + '=' + encodeURIComponent(value) + '; Path=/api/session; Max-Age=' + maxAge + '; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '');
}

function readCookie(request) {
  const raw = request.headers.get('cookie') || '';
  const hit = raw.split(/;\s*/).find(part => part.startsWith(COOKIE + '='));
  if (!hit) return '';
  try { return decodeURIComponent(hit.slice(COOKIE.length + 1)); } catch { return ''; }
}

// 다른 사이트에서 보낸 요청은 막는다. 같은 출처 요청인데 Origin 헤더가 빠지는 경우(사파리 홈 화면 앱 등)는
// Sec-Fetch-Site 로 판별하므로, 여기서 헤더 하나가 없다고 로그인 보관이 통째로 실패하지 않게 한다.
function requireSameOrigin(request) {
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if (origin === 'null') throw new StudyError('허용되지 않은 요청입니다.', 403);
  if (origin && origin !== new URL(request.url).origin) throw new StudyError('허용되지 않은 요청입니다.', 403);
  if (site && site !== 'same-origin' && site !== 'none') throw new StudyError('허용되지 않은 요청입니다.', 403);
  if (!origin && !site) throw new StudyError('허용되지 않은 요청입니다.', 403);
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
        // 만료·폐기된 열쇠(4xx)면 쿠키를 지운다. 통신 문제·서버 오류(0·5xx·429)는 쿠키를 그대로 두고 다음 실행에서 다시 시도한다.
        const status = Number(error?.status) || 0;
        const permanent = status >= 400 && status < 500;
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

// 서버가 로그인 열쇠를 보관하고 있는지만 알려 준다(값은 돌려주지 않는다). 앱이 보관 상태를 확인할 때 쓴다.
export async function GET(request) {
  return Response.json({ ok: true, keep: !!readCookie(request) }, { headers: NO_STORE });
}
