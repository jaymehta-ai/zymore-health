import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;

  const db = getFirebaseAdminDb();

  // Check doctor is verified
  const docSnap = await db.collection('doctor_profiles').doc(user.id).get();
  if (!docSnap.exists || docSnap.data()?.verificationStatus !== 'verified') {
    return NextResponse.json({ grants: [] });
  }

  const now = new Date().toISOString();
  const snap = await db.collection('access_grants')
    .where('doctor_uid', '==', user.id)
    .where('status', '==', 'active')
    .get();

  const grants = snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter((g) => { const data = g as unknown as { expiresAt?: string }; return !data.expiresAt || data.expiresAt > now; });

  return NextResponse.json({ grants });
}
