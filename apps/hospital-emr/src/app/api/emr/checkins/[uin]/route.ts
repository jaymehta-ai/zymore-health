import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ uin: string }> }) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital staff access is required.' }, { status: 403 });
  const { uin } = await params;
  const body = await request.json().catch(() => ({}));
  const doctorUid = typeof body.doctorUid === 'string' ? body.doctorUid : '';
  if (!/^HOSP-UIN-[A-Za-z0-9-]+$/.test(uin) || !doctorUid || doctorUid.includes('/')) return NextResponse.json({ error: 'Choose a valid patient and doctor.' }, { status: 400 });

  const db = getFirebaseAdminDb();
  const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
  const patientRef = db.collection('hospital_uin_map').doc(uin);
  const doctorSnap = await db.collection('doctor_profiles').doc(doctorUid).get();
  const doctor = doctorSnap.data();
  if (!doctorSnap.exists || !doctor || doctor.verificationStatus !== 'verified' || doctor.createdByHospital !== true || (doctor.hospitalId && doctor.hospitalId !== hospitalId)) return NextResponse.json({ error: 'Choose a verified doctor linked to this hospital.' }, { status: 400 });
  const patientSnap = await patientRef.get();
  if (!patientSnap.exists) return NextResponse.json({ error: 'Hospital patient record not found.' }, { status: 404 });
  await patientRef.update({ assignedDoctorUid: doctorUid, assignedDoctorId: doctor.doctorId || null, assignedDoctorName: doctor.fullName || 'Hospital doctor', hospitalId, identitySharing: 'hospital_emr_only', aiProcessing: false, reassignedAt: new Date().toISOString(), reassignedBy: user.id });
  await db.collection('access_audit').add({ event: 'hospital_patient_assigned_to_doctor', patient_uin: uin, doctor_uid: doctorUid, actor_uid: user.id, hospital_id: hospitalId, createdAt: new Date().toISOString() });
  return NextResponse.json({ success: true, assignedDoctorName: doctor.fullName || 'Hospital doctor' });
}
