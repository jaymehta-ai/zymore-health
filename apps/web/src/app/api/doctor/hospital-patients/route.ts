import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  const db = getFirebaseAdminDb();
  const doctor = await db.collection('doctor_profiles').doc(user.id).get();
  if (!doctor.exists || doctor.data()?.verificationStatus !== 'verified') return NextResponse.json({ error: 'A verified doctor profile is required.' }, { status: 403 });
  if (doctor.data()?.createdByHospital !== true) return NextResponse.json({ patients: [] });
  const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
  if (doctor.data()?.hospitalId && doctor.data()?.hospitalId !== hospitalId) return NextResponse.json({ patients: [] });
  const [snapshot, encounterSnapshot] = await Promise.all([
    db.collection('hospital_uin_map').where('assignedDoctorUid', '==', user.id).limit(200).get(),
    db.collection('mock_abdm_records').where('assigned_doctor_uid', '==', user.id).limit(500).get(),
  ]);
  const assignedPatients = snapshot.docs.filter(doc => !doc.data().hospitalId || doc.data().hospitalId === hospitalId);
  const encountersByUin = new Map<string, Record<string, unknown>[]>();
  for (const doc of encounterSnapshot.docs) {
    const record = doc.data();
    if (record.hospital_id && record.hospital_id !== hospitalId) continue;
    const uin = String(record.uin || '');
    if (uin) encountersByUin.set(uin, [...(encountersByUin.get(uin) || []), { id: doc.id, date: record.encounter_date || record.createdAt || '', recordType: record.record_type || 'Clinical encounter', summary: record.summary || '', clinicalForm: record.clinicalForm || null }]);
  }
  const patients = assignedPatients.map(doc => {
    const patient = doc.data();
    const uin = String(patient.uin || doc.id);
    return { uin, patientName: String(patient.patientName || 'Patient'), phone: patient.phone || null, abhaId: patient.abhaId || null, abhaStatus: String(patient.abhaStatus || 'not_provided'), visitReason: String(patient.visitReason || ''), checkedInAt: String(patient.createdAt || ''), status: String(patient.status || 'active'), records: (encountersByUin.get(uin) || []).sort((a, b) => String(b.date).localeCompare(String(a.date))) };
  }).sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt));
  await db.collection('access_audit').add({ event: 'hospital_assigned_patient_list_viewed', doctor_uid: user.id, actor_uid: user.id, hospital_id: hospitalId, count: patients.length, createdAt: new Date().toISOString() });
  return NextResponse.json({ patients });
}
