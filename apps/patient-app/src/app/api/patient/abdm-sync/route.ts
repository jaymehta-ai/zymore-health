import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  const db = getFirebaseAdminDb();

  // Get user's ABHA ID from profile
  const prof = await db.collection('user_profiles').doc(user.id).get();
  const abhaId = prof.data()?.abhaId as string | undefined;

  if (!abhaId) return NextResponse.json({ records: [] });

  const snap = await db.collection('mock_abdm_records')
    .where('patient_abha_id', '==', abhaId)
    .orderBy('createdAt', 'desc')
    .limit(20)
    .get();

  const records = snap.docs.map(d => ({
    id: d.id,
    title: `${d.data().record_type || 'Record'} — ${d.data().hospital_name || 'ABDM'}`,
    type: d.data().record_type || 'clinical',
    date: (d.data().createdAt as string)?.split('T')[0] || '',
    privacyTier: 'general',
    source: 'abdm',
    ...d.data(),
  }));

  return NextResponse.json({ records });
}
