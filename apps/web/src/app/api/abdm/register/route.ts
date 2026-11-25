import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  try {
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const ref = db.collection('user_profiles').doc(user.id);
    const profile = await ref.get();
    if (!profile.data()?.isComplete) return NextResponse.json({ error: 'Save your health profile before starting demo registration.' }, { status: 409 });
    const demoAbhaId = `DEMO-ABHA-${randomBytes(5).toString('hex').toUpperCase()}`;
    await ref.update({ hasAbha: 'yes', abhaNumber: demoAbhaId, abhaStatus: 'simulated_demo', abhaCreatedAt: new Date().toISOString() });
    await db.collection('access_audit').add({ event: 'simulated_abha_registration', patient_uid: user.id, actor_uid: user.id, createdAt: new Date().toISOString() });
    return NextResponse.json({ registered: true, abhaId: demoAbhaId, simulated: true });
  } catch (error) {
    console.error('Simulated ABHA registration failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not create demo ABHA registration.' }, { status: 500 });
  }
}
