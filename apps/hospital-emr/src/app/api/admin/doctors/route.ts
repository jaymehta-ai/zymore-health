import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const db = getFirebaseAdminDb();
  const snap = await db.collection('doctor_profiles').orderBy('createdAt', 'desc').get();
  const doctors = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ doctors, hospitalId: process.env.HOSPITAL_ID || 'zymore-demo-hospital' });
}

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = await request.json();
  const doctorUid = typeof body.doctorUid === 'string' ? body.doctorUid.trim() : '';
  const action = body.action;
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : '';
  if (!doctorUid || doctorUid.length > 128 || doctorUid.includes('/') || !['approve', 'reject', 'link'].includes(action)) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const db = getFirebaseAdminDb();
  // doctor_profiles documents are keyed by Firebase UID; doctorId is only a display ID.
  const docRef = db.collection('doctor_profiles').doc(doctorUid);
  const snap = await docRef.get();
  if (!snap.exists) return NextResponse.json({ error: 'Doctor application not found.' }, { status: 404 });
  if (action === 'link') {
    if (snap.data()?.verificationStatus !== 'verified') return NextResponse.json({ error: 'Only verified doctors can be linked to this hospital.' }, { status: 409 });
    const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
    const existingHospitalId = snap.data()?.hospitalId;
    if (existingHospitalId && existingHospitalId !== hospitalId) return NextResponse.json({ error: 'This doctor is already linked to another hospital.' }, { status: 409 });
    await docRef.update({ createdByHospital: true, hospitalId, linkedBy: user.id, linkedAt: new Date().toISOString() });
    return NextResponse.json({ success: true, doctorUid, verificationStatus: 'verified', linkedToHospital: true });
  }
  if (snap.data()?.verificationStatus !== 'pending') {
    return NextResponse.json({ error: 'This application has already been reviewed.' }, { status: 409 });
  }
  const reviewedAt = new Date().toISOString();
  await docRef.update({
    verificationStatus: action === 'approve' ? 'verified' : 'rejected',
    reviewedBy: user.id,
    reviewedAt,
    reviewNotes: notes || null,
    ...(action === 'approve' ? { createdByHospital: true, hospitalId: process.env.HOSPITAL_ID || 'zymore-demo-hospital' } : {}),
  });

  return NextResponse.json({ success: true, doctorUid, verificationStatus: action === 'approve' ? 'verified' : 'rejected' });
}
