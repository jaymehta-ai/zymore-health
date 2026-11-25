import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital staff access is required.' }, { status: 403 });

  const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
  const snapshot = await getFirebaseAdminDb().collection('doctor_profiles').where('verificationStatus', '==', 'verified').get();
  const doctors = snapshot.docs
    .filter(doc => doc.data().createdByHospital === true && (!doc.data().hospitalId || doc.data().hospitalId === hospitalId))
    .map(doc => ({ id: doc.id, doctorId: doc.data().doctorId || '', fullName: doc.data().fullName || 'Hospital doctor', specialty: doc.data().specialty || '' }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
  return NextResponse.json({ doctors });
}
