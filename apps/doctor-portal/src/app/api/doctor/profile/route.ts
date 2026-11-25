import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;

  const db = getFirebaseAdminDb();
  const snap = await db.collection('doctor_profiles').doc(user.id).get();
  if (!snap.exists) return NextResponse.json({ error: 'Doctor profile not found.' }, { status: 404 });
  return NextResponse.json(snap.data());
}
