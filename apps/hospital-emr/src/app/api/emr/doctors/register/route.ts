import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminAuth, getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

function randomHex(n: number) {
  return [...Array(n)].map(() => Math.floor(Math.random() * 16).toString(16)).join('').toUpperCase();
}

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Forbidden: only admin staff can register doctors.' }, { status: 403 });

  const body = await request.json();
  const { fullName, specialty, registrationNumber, registrationCouncil, email, temporaryPassword, hprId } = body;
  if (!fullName || !specialty || !registrationNumber || !registrationCouncil || !email || !temporaryPassword) {
    return NextResponse.json({ error: 'All required fields must be provided.' }, { status: 400 });
  }

  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();

  const userRecord = await auth.createUser({ email, password: temporaryPassword, displayName: fullName });
  const doctorId = 'ZMD-' + randomHex(6);

  await db.collection('doctor_profiles').doc(userRecord.uid).set({
    user_id: userRecord.uid,
    doctorId,
    fullName,
    specialty,
    registrationNumber,
    registrationCouncil,
    hprId: hprId || null,
    verificationStatus: 'pending',
    createdAt: new Date().toISOString(),
    createdByHospital: true,
    hospitalId: process.env.HOSPITAL_ID || 'zymore-demo-hospital',
  });

  return NextResponse.json({ doctorId, uid: userRecord.uid });
}
