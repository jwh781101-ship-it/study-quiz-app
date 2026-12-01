// 백그라운드 Job 저장소 도우미.
// 브라우저 번들에는 포함하지 않는다(서버 라우트에서만 사용). Supabase 클라이언트는 호출하는 쪽이 넘긴다.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// 클라이언트가 기다리지 않고 화면을 떠날 수 있는 작업 종류.
export const JOB_KINDS = ['quiz', 'solve', 'photo_grade'];
const KIND_BY_OPERATION = {
  quiz: 'quiz',
  quiz_photos: 'quiz',
  solve: 'solve',
  solve_photos: 'solve',
  photo_chat_solve: 'solve',
  grade_photo_beta: 'photo_grade',
};

export function jobKindFor(operation) {
  const kind = KIND_BY_OPERATION[operation];
  return JOB_KINDS.includes(kind) ? kind : null;
}

// 무작위 jobToken. DB에는 sha256만 저장하고 원문은 클라이언트에만 돌려준다.
export function newJobToken() {
  return randomBytes(32).toString('base64url');
}

export function hashJobToken(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isJobId(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

// 마이그레이션 전이면 테이블이 없어도 앱이 죽지 않도록 이 오류만 구분해 동기 처리로 폴백한다.
export function isMissingJobsTable(error) {
  const code = error?.code;
  if (code === '42P01' || code === 'PGRST205' || code === 'PGRST116') return true;
  const message = String(error?.message || '');
  return /relation ["']?public\.ai_jobs["']? does not exist/i.test(message)
    || /Could not find the table/i.test(message)
    || /schema cache/i.test(message) && /ai_jobs/i.test(message);
}

// 저장된 오류 문구는 사용자에게 보여줄 수 있는 것만 남긴다. 주소·토큰·긴 난수는 가린다.
export function jobErrorText(error) {
  const raw = typeof error?.message === 'string' ? error.message : '';
  const usable = error && typeof error.status === 'number' && raw.trim() ? raw : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
  return usable
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/https?:\/\/\S+/gi, '[주소 생략]')
    .replace(/[A-Za-z0-9_-]{32,}/g, '[값 생략]')
    .trim()
    .slice(0, 300);
}

// pending 행을 만든다. 테이블이 없거나 저장에 실패하면 예외를 던져 호출한 쪽이 동기 처리로 폴백한다.
export async function createJob(db, { kind, tokenHash }) {
  if (!db) throw new Error('job store unavailable');
  if (!JOB_KINDS.includes(kind)) throw new Error('invalid job kind');
  const { data, error } = await db
    .from('ai_jobs')
    .insert({ kind, token_hash: tokenHash, status: 'pending' })
    .select('id')
    .single();
  if (error) throw error;
  if (!data || !isJobId(data.id)) throw new Error('job id missing');
  return { id: data.id };
}

export async function finishJob(db, id, result) {
  if (!db || !isJobId(id)) return false;
  const { error } = await db.from('ai_jobs').update({ status: 'done', result, error_message: null }).eq('id', id);
  if (error) {
    console.error('ai_jobs finish failed', error.code || error.message);
    return false;
  }
  return true;
}

// 처리 중인 답변 일부를 기록한다. 이미 끝난 작업은 덮어쓰지 않는다(status가 pending일 때만).
export const MAX_PARTIAL = 30000;
export async function progressJob(db, id, partial) {
  if (!db || !isJobId(id) || typeof partial !== 'string' || !partial) return false;
  const { error } = await db.from('ai_jobs').update({ result: { partial: partial.slice(0, MAX_PARTIAL) } }).eq('id', id).eq('status', 'pending');
  if (error) return false;
  return true;
}

export async function failJob(db, id, message) {
  if (!db || !isJobId(id)) return false;
  const { error } = await db.from('ai_jobs').update({ status: 'error', error_message: String(message || '').slice(0, 300), result: null }).eq('id', id);
  if (error) {
    console.error('ai_jobs fail update failed', error.code || error.message);
    return false;
  }
  return true;
}

// id와 토큰이 모두 맞을 때만 작업 내용을 돌려준다. 토큰이 다르면 존재 여부도 알려주지 않는다.
export async function loadJob(db, id, token) {
  if (!db) return { status: 'unavailable' };
  if (!isJobId(id) || typeof token !== 'string' || token.length < 20 || token.length > 200) return { status: 'not_found' };
  const { data, error } = await db
    .from('ai_jobs')
    .select('token_hash,status,result,error_message,kind,created_at')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    if (isMissingJobsTable(error)) return { status: 'unavailable' };
    console.error('ai_jobs load failed', error.code || error.message);
    return { status: 'unavailable' };
  }
  if (!data || typeof data.token_hash !== 'string') return { status: 'not_found' };
  const expected = Buffer.from(data.token_hash, 'hex');
  const actual = Buffer.from(hashJobToken(token), 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return { status: 'not_found' };
  const status = data.status === 'done' || data.status === 'error' ? data.status : 'pending';
  if (status === 'done') return { status, result: data.result, kind: data.kind, createdAt: data.created_at };
  if (status === 'error') return { status, error: typeof data.error_message === 'string' && data.error_message.trim() ? data.error_message : '요청을 처리하지 못했습니다. 다시 시도해 주세요.', kind: data.kind, createdAt: data.created_at };
  const partial = data.result && typeof data.result === 'object' && typeof data.result.partial === 'string' ? data.result.partial.slice(0, MAX_PARTIAL) : '';
  return { status, kind: data.kind, createdAt: data.created_at, partial };
}
