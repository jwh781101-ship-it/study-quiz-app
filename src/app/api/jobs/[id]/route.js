import { serviceDb } from '../../../lib/ai-server';
import { loadJob } from '../../../lib/ai-jobs';

// 백그라운드 작업 상태 조회. jobId 와 x-job-token 이 모두 맞아야 결과를 돌려준다.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE = { 'Cache-Control': 'no-store, no-transform' };
const notFound = () => Response.json({ error: '작업을 찾을 수 없습니다. 새로 요청해 주세요.' }, { status: 404, headers: NO_STORE });

export async function GET(request, context) {
  const params = await context?.params;
  const id = typeof params?.id === 'string' ? params.id : '';
  const token = request.headers.get('x-job-token') || '';
  const db = serviceDb();
  if (!db) {
    return Response.json({ error: '작업 저장소가 설정되지 않았습니다. 잠시 후 다시 시도해 주세요.', code: 'jobs_unavailable' }, { status: 503, headers: NO_STORE });
  }
  let job;
  try {
    job = await loadJob(db, id, token);
  } catch (error) {
    console.error('jobs route error', error?.code || error?.message);
    return Response.json({ error: '작업 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 503, headers: NO_STORE });
  }
  if (job.status === 'not_found') return notFound();
  if (job.status === 'unavailable') {
    return Response.json({ error: '작업 저장소가 준비되지 않았습니다. 화면에서 다시 요청해 주세요.', code: 'jobs_unavailable' }, { status: 503, headers: NO_STORE });
  }
  if (job.status === 'done') return Response.json({ status: 'done', kind: job.kind, result: job.result ?? null }, { headers: NO_STORE });
  if (job.status === 'error') return Response.json({ status: 'error', kind: job.kind, error: job.error || '요청을 처리하지 못했습니다. 다시 시도해 주세요.' }, { headers: NO_STORE });
  return Response.json({ status: 'pending', kind: job.kind, startedAt: job.createdAt || null, ...(job.partial ? { partial: job.partial } : {}) }, { headers: NO_STORE });
}

export async function POST() {
  return Response.json({ error: '작업 상태는 GET으로만 확인할 수 있습니다.' }, { status: 405, headers: NO_STORE });
}
