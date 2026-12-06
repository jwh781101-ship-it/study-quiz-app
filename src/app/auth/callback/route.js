// OAuth·비밀번호 재설정 메일에서 돌아오는 지점.
// Supabase 의 Redirect URL 허용 목록에 없는 주소로 요청하면 Site URL(www.aitestu.com)로 떨어지는데,
// 예전에는 그 요청의 호스트를 그대로 이어받아 vercel.app 미리보기 도메인에 세션이 만들어지고
// 정작 aitestu.com 은 게스트로 남았다. 서비스 도메인에서는 항상 www.aitestu.com 한 곳으로 모은다.
const CANONICAL_ORIGIN = 'https://www.aitestu.com';

function callbackOrigin(url) {
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.local')) return url.origin;
  if (host === 'aitestu.com' || host === 'www.aitestu.com' || host.endsWith('.vercel.app')) return CANONICAL_ORIGIN;
  return url.origin;
}

export async function GET(request) {
  const u = new URL(request.url);
  const target = new URL('/auth/complete', callbackOrigin(u));
  for (const key of ['code', 'error', 'error_description', 'type']) {
    const v = u.searchParams.get(key);
    if (v) target.searchParams.set(key, v);
  }
  return Response.redirect(target, 307);
}
