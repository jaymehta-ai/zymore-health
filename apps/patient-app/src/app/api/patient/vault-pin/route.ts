import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import bcrypt from 'bcrypt';

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  const { pin } = await request.json();
  if (!pin || !/^\d{4}$/.test(pin)) return NextResponse.json({ error: 'PIN must be exactly 4 digits.' }, { status: 400 });

  const db = getFirebaseAdminDb();
  const hash = await bcrypt.hash(pin, 10);
  await db.collection('user_profiles').doc(user.id).set({ vaultPinHash: hash, updatedAt: new Date().toISOString() }, { merge: true });
  return NextResponse.json({ success: true });
}
