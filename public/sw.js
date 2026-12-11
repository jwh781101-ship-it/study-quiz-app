/* AI시험도우미 서비스 워커
 *
 * 목적: TWA/PWA 설치 요건을 채우고, 반복해서 쓰는 정적 자산(아이콘·마스코트·사운드·폰트·해시된 JS/CSS)을
 * 기기 캐시에서 빠르게 준다.
 *
 * 안전 원칙
 * - HTML 문서(화면)와 /api/ 응답은 절대 캐시하지 않는다. 배포 직후 예전 화면이나 예전 API 응답이 남지 않도록
 *   네비게이션 요청은 서비스 워커가 손대지 않고 브라우저가 그대로 처리한다.
 * - 캐시는 정적 경로에만 쓰고, /_next/static/ 은 파일 이름에 해시가 있어 내용이 바뀌지 않는다.
 *   나머지 정적 파일은 캐시를 먼저 주되 뒤에서 새 파일로 조용히 갱신한다(사용자는 다음 방문에 새 파일을 받는다).
 * - 새 버전이 활성화되면 이전 버전 캐시를 지운다.
 */
const CACHE_PREFIX = 'aitestu-static-';
const CACHE_NAME = CACHE_PREFIX + 'v1';
const MAX_ENTRIES = 150;

const IMMUTABLE_PATHS = ['/_next/static/'];
const STATIC_PATHS = ['/mascots/', '/sounds/', '/themes/', '/fonts/', '/english/', '/icons/'];
const STATIC_FILES = new Set([
  '/quiz-icon-192.png',
  '/quiz-icon-512.png',
  '/quiz-icon-maskable-512.png',
  '/quiz-favicon.png',
  '/quiz-apple.png',
  '/apple-touch-icon.png',
  '/favicon.png',
  '/app-icon.svg',
  '/hero.jpg',
]);

function isImmutable(pathname) {
  return IMMUTABLE_PATHS.some((prefix) => pathname.startsWith(prefix));
}

function isStatic(pathname) {
  return STATIC_FILES.has(pathname) || STATIC_PATHS.some((prefix) => pathname.startsWith(prefix));
}

async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_ENTRIES) return;
  for (const key of keys.slice(0, keys.length - MAX_ENTRIES)) await cache.delete(key);
}

async function putInCache(request, response) {
  if (!response || response.status !== 200 || response.type === 'opaque') return;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response.clone());
  await trimCache(cache);
}

// 해시된 파일: 캐시 우선, 없으면 받아서 저장.
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  await putInCache(request, response);
  return response;
}

// 그 밖의 정적 파일: 캐시를 먼저 주고, 뒤에서 새 파일을 받아 갱신.
async function staleWhileRevalidate(event) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(event.request);
  const network = fetch(event.request)
    .then(async (response) => {
      await putInCache(event.request, response);
      return response;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(network);
    return hit;
  }
  const response = await network;
  if (response) return response;
  return new Response('', { status: 504, statusText: 'offline' });
}

self.addEventListener('install', () => {
  // 새 워커를 바로 대기 상태로 올린다(캐시는 첫 요청 때 채운다).
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try { url = new URL(request.url); } catch { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // 화면(HTML) 이동은 캐시한 사본을 주지 않는다.
  const accept = request.headers.get('accept') || '';
  if (request.mode === 'navigate' || accept.includes('text/html')) return;

  // 사운드·영상의 구간 요청은 그대로 흘려보낸다.
  if (request.headers.has('range')) return;

  if (isImmutable(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (isStatic(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event));
  }
});
