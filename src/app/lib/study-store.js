// 학습 기록 API가 공유하는 서버 전용 도우미. 브라우저 번들에는 포함하지 않는다.
import { createClient } from '@supabase/supabase-js';

export class StudyError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function serverClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new StudyError('학습 기록 저장소가 설정되지 않았습니다. 잠시 후 다시 시도해 주세요.', 503);
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Authorization: Bearer <access token> 으로 본인을 확인한다. 토큰의 사용자만 자기 기록에 접근한다.
export async function requireUser(request) {
  const header = request.headers.get('authorization') || '';
  if (!/^Bearer \S+$/.test(header)) throw new StudyError('로그인이 필요합니다. 다시 로그인해 주세요.', 401);
  const supabase = serverClient();
  const { data, error } = await supabase.auth.getUser(header.slice(7));
  if (error || !data?.user?.id) throw new StudyError('로그인이 만료되었습니다. 다시 로그인해 주세요.', 401);
  return { supabase, user: data.user };
}

// 마이그레이션 전이면 테이블이 없어도 앱이 죽지 않도록 이 오류만 구분해 폴백한다.
export function isMissingRelation(error, table) {
  const code = error?.code;
  if (code === '42P01' || code === 'PGRST205' || code === 'PGRST116') return true;
  const message = String(error?.message || '');
  return new RegExp('relation ["\']?public\\.' + table + '["\']? does not exist', 'i').test(message)
    || /Could not find the table/i.test(message);
}

export function isMissingTable(error) {
  return isMissingRelation(error, 'user_study_data');
}

export function checkOrigin(request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) throw new StudyError('허용되지 않은 요청입니다.', 403);
}

export async function readJson(request, maxBytes = 2 * 1024 * 1024) {
  const type = (request.headers.get('content-type') || '').toLowerCase();
  if (!type.startsWith('application/json')) throw new StudyError('JSON 형식으로 요청해 주세요.', 415);
  if (Number(request.headers.get('content-length')) > maxBytes) throw new StudyError('요청 내용이 너무 큽니다.', 413);
  const raw = await request.text();
  if (raw.length > maxBytes) throw new StudyError('요청 내용이 너무 큽니다.', 413);
  let body;
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    throw new StudyError('요청 형식이 올바르지 않습니다.', 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new StudyError('요청 형식이 올바르지 않습니다.', 400);
  return body;
}

export const NO_STORE = { 'Cache-Control': 'no-store' };

export function studyErrorResponse(error) {
  const status = error instanceof StudyError ? error.status : 500;
  const message = error instanceof StudyError ? error.message : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
  if (!(error instanceof StudyError)) console.error('study data route error', error?.code || error?.message);
  return Response.json({ error: message }, { status, headers: NO_STORE });
}
