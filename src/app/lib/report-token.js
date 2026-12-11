import { createHash, randomBytes } from 'node:crypto';

// 부모 리포트 링크 토큰. 추측 불가능한 값이고, 서버에는 sha256 해시만 저장한다.
export const REPORT_TOKEN_BYTES = 24;

export function newReportToken() {
  return randomBytes(REPORT_TOKEN_BYTES).toString('base64url');
}

export function hashReportToken(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}

export function validReportToken(token) {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{24,80}$/.test(token);
}
