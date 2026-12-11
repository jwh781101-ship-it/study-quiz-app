// 이용권(유료) 구매 전에 반드시 갖춰져야 할 것을 한 곳에서 판정한다.
//  - 복구 수단: 아이디만 만든 계정은 비밀번호를 잊으면 이용권까지 잃는다. 결제 전에 이메일/Google 연결을 요구한다.
//  - 보호자 동의: 만 14세 미만은 법정대리인 동의가 있어야 개인정보 처리와 결제가 가능하다.
//  - 결제 연결: 스토어 인앱 결제(Play Billing) 연결 전에는 결제를 열지 않는다.
// 화면과 서버가 같은 판정을 쓰도록 의존성 없는 순수 함수로 둔다.

export const CONSENT_VERSION = '2026-12-11';

export const PURCHASE_BLOCKER_TEXT = {
  recovery: '비밀번호를 잊어도 이용권을 되찾을 수 있도록 복구용 이메일이나 Google 계정을 먼저 연결해 주세요.',
  guardian: '만 14세 미만은 보호자(법정대리인) 동의가 필요해요.',
  billing: '스토어 인앱 결제 연결이 아직 준비 중이에요. 준비되면 앱 안에서 바로 살 수 있어요.',
};

// birthDate(YYYY-MM-DD)로 만 나이 14세 미만인지 본다. 알 수 없으면 null.
export function isUnder14(birthDate, now = new Date()) {
  if (typeof birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const born = new Date(birthDate + 'T00:00:00Z');
  // 2012-02-30 처럼 달력에 없는 날짜는 다른 날로 넘어가므로 실제 날짜인지 다시 확인한다.
  if (!Number.isFinite(born.getTime()) || born.toISOString().slice(0, 10) !== birthDate) return null;
  let age = now.getUTCFullYear() - born.getUTCFullYear();
  const month = now.getUTCMonth() - born.getUTCMonth();
  if (month < 0 || (month === 0 && now.getUTCDate() < born.getUTCDate())) age -= 1;
  if (age < 0 || age > 120) return null;
  return age < 14;
}

// 구매 화면을 열기 전에 부르는 검사. 통과하면 빈 배열을 돌려준다.
export function purchaseBlockers(input = {}) {
  const blockers = [];
  const email = typeof input.email === 'string' ? input.email.trim() : '';
  const providers = Array.isArray(input.providers) ? input.providers : [];
  const linked = providers.some(provider => provider && provider !== 'id' && provider !== 'email');
  const recoveryReady = Boolean(input.recoveryEmail) || (Boolean(email) && !input.isIdAccount) || linked;
  if (!recoveryReady) blockers.push('recovery');
  if (input.under14 === true && input.guardianConsent !== true) blockers.push('guardian');
  if (input.billingReady !== true) blockers.push('billing');
  return blockers;
}

export const purchaseReady = input => purchaseBlockers(input).length === 0;
