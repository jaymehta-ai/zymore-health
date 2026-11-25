import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import bcrypt from 'bcrypt';
import crypto from 'crypto';

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  const { pin } = await request.json();
  if (!pin || !/^\d{4}$/.test(pin)) return NextResponse.json({ error: 'PIN must be exactly 4 digits.' }, { status: 400 });

  const db = getFirebaseAdminDb();
  const attemptsRef = db.collection('vault_pin_attempts').doc(user.id);
  const nowMs = Date.now();
  const allowed = await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(attemptsRef);
    const data = snapshot.data();
    const lockedUntil = Date.parse(String(data?.lockedUntil || ''));
    if (Number.isFinite(lockedUntil) && lockedUntil > nowMs) return { allowed: false, retryAfter: Math.ceil((lockedUntil - nowMs) / 1000) };
    const windowStart = Date.parse(String(data?.windowStart || ''));
    const attempts = Number.isFinite(windowStart) && nowMs - windowStart < 15 * 60 * 1000 ? Number(data?.attempts || 0) : 0;
    if (attempts >= 5) {
      const lockExpiry = new Date(nowMs + 15 * 60 * 1000).toISOString();
      transaction.set(attemptsRef, { attempts, windowStart: new Date(nowMs).toISOString(), lockedUntil: lockExpiry, updatedAt: new Date(nowMs).toISOString() }, { merge: true });
      return { allowed: false, retryAfter: 15 * 60 };
    }
    transaction.set(attemptsRef, { attempts: attempts + 1, windowStart: Number.isFinite(windowStart) && nowMs - windowStart < 15 * 60 * 1000 ? data?.windowStart : new Date(nowMs).toISOString(), updatedAt: new Date(nowMs).toISOString() }, { merge: true });
    return { allowed: true, retryAfter: 0 };
  });
  if (!allowed.allowed) return NextResponse.json({ error: 'Too many vault PIN attempts. Try again later.', retryAfterSeconds: allowed.retryAfter }, { status: 429 });
  const profSnap = await db.collection('user_profiles').doc(user.id).get();
  const hash = profSnap.data()?.vaultPinHash as string | undefined;
  if (!hash) return NextResponse.json({ error: 'No vault PIN set.' }, { status: 400 });

  const match = await bcrypt.compare(pin, hash);
  if (!match) return NextResponse.json({ error: 'Incorrect PIN.' }, { status: 401 });
  await attemptsRef.delete().catch(() => undefined);

  // Store session token in Firestore with 30-min expiry
  const sessionToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  await db.collection('vault_sessions').doc(sessionToken).set({
    userId: user.id,
    expiresAt,
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ unlocked: true, sessionToken, expiresAt });
}
