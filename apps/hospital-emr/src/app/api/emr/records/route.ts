import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital staff access is required.' }, { status: 403 });

  try {
    const db = getFirebaseAdminDb();
    const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
    const doctorUid = request.nextUrl.searchParams.get('doctorUid') || '';
    const [doctorSnapshot, uinSnapshot, recordSnapshot] = await Promise.all([
      db.collection('doctor_profiles').where('verificationStatus', '==', 'verified').get(),
      db.collection('hospital_uin_map').limit(1000).get(),
      db.collection('mock_abdm_records').limit(2000).get(),
    ]);

    const doctors = doctorSnapshot.docs
      .filter(doc => doc.data().createdByHospital === true && (!doc.data().hospitalId || doc.data().hospitalId === hospitalId))
      .map(doc => ({ id: doc.id, doctorId: doc.data().doctorId || '', fullName: doc.data().fullName || 'Hospital doctor', specialty: doc.data().specialty || '' }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    if (doctorUid && !doctors.some(doctor => doctor.id === doctorUid)) return NextResponse.json({ error: 'Doctor not found in this hospital.' }, { status: 404 });

    const patientByUin = new Map<string, Record<string, unknown>>(uinSnapshot.docs.filter(doc => !doc.data().hospitalId || doc.data().hospitalId === hospitalId).map(doc => [doc.id, { id: doc.id, ...doc.data() } as Record<string, unknown>] as const));
    const records = recordSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Record<string, unknown>))
      .filter(record => record.hospital_id === hospitalId || (!record.hospital_id && patientByUin.has(String(record.uin || ''))))
      .map(record => {
        const uin = String(record.uin || '');
        const patient = patientByUin.get(uin);
        const assignedDoctorUid = String(record.assigned_doctor_uid || record.doctor_id || patient?.assignedDoctorUid || '');
        return {
          id: String(record.id),
          uin,
          patientName: String(record.patient_name || patient?.patientName || 'Patient identity unavailable'),
          phone: patient?.phone || null,
          abhaId: record.patient_abha_id || patient?.abhaId || null,
          abhaStatus: patient?.abhaStatus || 'not_provided',
          doctorUid: assignedDoctorUid,
          doctorName: String(record.assigned_doctor_name || patient?.assignedDoctorName || doctors.find(item => item.id === assignedDoctorUid)?.fullName || 'Unassigned doctor'),
          recordType: String(record.record_type || 'Clinical encounter'),
          simulated: record.simulated === true,
          hospitalName: String(record.hospital_name || 'Hospital'),
          date: String(record.encounter_date || record.createdAt || ''),
          summary: String(record.summary || ''),
          clinicalForm: record.clinicalForm || null,
          fhir: record.fhir || null,
          source: String(record.source || 'hospital_emr'),
        };
      })
      .filter(record => record.uin && record.doctorUid);

    const patients = [...patientByUin.values()].map(patient => ({
      uin: String(patient.uin || patient.id || ''),
      patientName: String(patient.patientName || 'Patient'),
      phone: patient.phone || null,
      abhaId: patient.abhaId || null,
      abhaStatus: String(patient.abhaStatus || 'not_provided'),
      assignedDoctorUid: String(patient.assignedDoctorUid || ''),
      assignedDoctorName: String(patient.assignedDoctorName || ''),
      visitReason: String(patient.visitReason || ''),
      createdAt: String(patient.createdAt || ''),
      records: records.filter(record => record.uin === String(patient.uin || patient.id || '')).sort((a, b) => b.date.localeCompare(a.date)),
    }));

    if (!doctorUid) return NextResponse.json({ doctors, patients, records, hospitalId });
    const doctor = doctors.find(item => item.id === doctorUid)!;
    const doctorPatients = patients
      .filter(patient => patient.assignedDoctorUid === doctorUid || patient.records.some(record => record.doctorUid === doctorUid))
      .map(patient => ({ ...patient, records: patient.records.filter(record => record.doctorUid === doctorUid) }))
      .sort((a, b) => a.patientName.localeCompare(b.patientName));
    const dayMap = new Map<string, typeof records>();
    for (const record of records.filter(item => item.doctorUid === doctorUid && item.date)) {
      const day = record.date.slice(0, 10);
      dayMap.set(day, [...(dayMap.get(day) || []), record]);
    }
    const visitDays = [...dayMap.entries()].map(([date, dayRecords]) => ({ date, count: dayRecords.length } )).sort((a, b) => b.date.localeCompare(a.date));
    await db.collection('access_audit').add({ event: 'hospital_doctor_records_viewed', doctor_uid: doctorUid, actor_uid: user.id, hospital_id: hospitalId, createdAt: new Date().toISOString() });
    return NextResponse.json({ doctor, patients: doctorPatients, visitDays, hospitalId });
  } catch (error) {
    console.error('Hospital records read failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not load hospital records.' }, { status: 500 });
  }
}
