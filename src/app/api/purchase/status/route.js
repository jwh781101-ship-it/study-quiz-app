import { requireUser, NO_STORE, studyErrorResponse } from '../../../lib/study-store';
import { purchaseBlockers, PURCHASE_BLOCKER_TEXT, CONSENT_VERSION } from '../../../lib/purchase';
import { PASS_PRODUCTS } from '../../../lib/ai-server';
import { isIdAccountEmail } from '../../../lib/account-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 이용권 구매 화면을 열기 전에 확인하는 상태. 결제(Play Billing) 연결 전에는 ready 가 false 다.
export async function GET(request) {
  try {
    const { supabase, user } = await requireUser(request);
    const { data: profile } = await supabase.from('profiles').select('recovery_email').eq('id', user.id).maybeSingle();
    let providers = [];
    try {
      const { data } = await supabase.auth.admin.getUserById(user.id);
      providers = Array.isArray(data?.user?.identities) ? data.user.identities.map(item => item?.provider).filter(Boolean) : [];
    } catch {}
    const under14 = user.user_metadata?.under14 === true;
    const blockers = purchaseBlockers({
      email: user.email,
      isIdAccount: isIdAccountEmail(user.email),
      recoveryEmail: profile?.recovery_email || user.user_metadata?.recovery_email || '',
      providers,
      under14,
      guardianConsent: user.user_metadata?.guardian_consent === true,
      billingReady: process.env.PLAY_BILLING_READY === '1',
    });
    return Response.json({
      ready: blockers.length === 0,
      blockers,
      blockerText: PURCHASE_BLOCKER_TEXT,
      consentVersion: CONSENT_VERSION,
      products: Object.entries(PASS_PRODUCTS).map(([id, product]) => ({ id, ...product })),
    }, { headers: NO_STORE });
  } catch (error) {
    return studyErrorResponse(error);
  }
}
