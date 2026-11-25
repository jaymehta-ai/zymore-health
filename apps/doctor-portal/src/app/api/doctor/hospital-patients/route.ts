import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  const db = getFirebaseAdminDb();
  const doctorSnap = await db.collection('doctor_profiles').doc(user.id).get();
  const doctor = doctorSnap.data();
  if (!doctorSnap.exists || !doctor || doctor.verificationStatus !== 'verified') return NextResponse.json({ error: 'A verified doctor profile is required.' }, { status: 403 });
  if (doctor.createdByHospital !== true) return NextResponse.json({ patients: [] });
  const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
  if (doctor.hospitalId && doctor.hospitalId !== hospitalId) return NextResponse.json({ patients: [] });

  const [checkins, encounters] = await Promise.all([
    db.collection('hospital_uin_map').where('assignedDoctorUid', '==', user.id).limit(200).get(),
    db.collection('mock_abdm_records').where('assigned_doctor_uid', '==', user.id).limit(500).get(),
  ]);
  const assignedCheckins = checkins.docs.filter(snapshot => !snapshot.data().hospitalId || snapshot.data().hospitalId === hospitalId);
  const assignedUins = new Set(assignedCheckins.map(snapshot => String(snapshot.data().uin || snapshot.id)));
  const byUin = new Map<string, Record<string, unknown>[]>();
  for (const snapshot of encounters.docs) {
    const record = snapshot.data();
    const uin = String(record.uin || '');
    if (record.hospital_id ? record.hospital_id !== hospitalId : !assignedUins.has(uin)) continue;
    if (!uin) continue;
    byUin.set(uin, [...(byUin.get(uin) || []), { id: snapshot.id, date: record.encounter_date || record.createdAt || '', type: record.record_type || 'Clinical encounter', summary: record.summary || '', simulated: record.simulated === true }]);
  }
  const patients = assignedCheckins.map(snapshot => {
    const record = snapshot.data();
    const uin = String(record.uin || snapshot.id);
    return { uin, patientName: String(record.patientName || 'Patient'), phone: record.phone || null, abhaId: record.abhaId || null, abhaStatus: record.abhaStatus || 'not_provided', visitReason: String(record.visitReason || ''), checkedInAt: String(record.createdAt || ''), records: (byUin.get(uin) || []).sort((a, b) => String(b.date).localeCompare(String(a.date))) };
  }).sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt));
  await db.collection('access_audit').add({ event: 'hospital_assigned_patient_list_viewed', doctor_uid: user.id, actor_uid: user.id, hospital_id: hospitalId, count: patients.length, createdAt: new Date().toISOString() });
  return NextResponse.json({ patients });
}
