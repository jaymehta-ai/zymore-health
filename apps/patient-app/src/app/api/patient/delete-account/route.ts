import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb, getFirebaseAdminAuth } from '@/lib/firebaseAdmin';

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;

  const db = getFirebaseAdminDb();
  const auth = getFirebaseAdminAuth();

  // Delete all Firestore data
  const collections = ['health_records', 'access_grants', 'access_audit'];
  for (const col of collections) {
    const snap = await db.collection(col).where('userId', '==', user.id).get();
    const batch = db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    if (!snap.empty) await batch.commit();
  }

  // Also delete grants where patient_uid matches
  const grantSnap = await db.collection('access_grants').where('patient_uid', '==', user.id).get();
  const batch2 = db.batch();
  grantSnap.docs.forEach(d => batch2.delete(d.ref));
  if (!grantSnap.empty) await batch2.commit();

  // Delete user profile
  await db.collection('user_profiles').doc(user.id).delete();

  // Delete Firebase Auth user
  await auth.deleteUser(user.id);

  return NextResponse.json({ deleted: true });
}
