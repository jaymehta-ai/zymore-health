import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;

  const db = getFirebaseAdminDb();

  // Verify doctor
  const docSnap = await db.collection('doctor_profiles').doc(user.id).get();
  if (!docSnap.exists || docSnap.data()?.verificationStatus !== 'verified') {
    return NextResponse.json({ error: 'Doctor is not verified.' }, { status: 403 });
  }

  const { uin, clinicalForm, grantId } = await request.json();
  if (typeof grantId !== 'string' || !grantId || !clinicalForm || typeof clinicalForm !== 'object') return NextResponse.json({ error: 'An active patient grant and clinical form are required.' }, { status: 400 });
  const vitals = clinicalForm.vitals && typeof clinicalForm.vitals === 'object' ? clinicalForm.vitals as Record<string, unknown> : {};
  const vitalRanges: Record<string, [number, number]> = { systolicBp: [1, 300], diastolicBp: [1, 200], temperatureC: [20, 50], oxygenSaturation: [0, 100], pulseBpm: [1, 300], respiratoryRate: [1, 100] };
  const normalizedVitals: Record<string, number | string> = {};
  for (const [key, [min, max]] of Object.entries(vitalRanges)) {
    if (typeof vitals[key] === 'string' && (vitals[key] as string).trim().toUpperCase() === 'N/A') {
      normalizedVitals[key] = 'N/A';
      continue;
    }
    const value = Number(vitals[key]);
    if (vitals[key] === undefined || vitals[key] === null || vitals[key] === '' || !Number.isFinite(value) || value < min || value > max) {
      return NextResponse.json({ error: `Enter a valid ${key} reading before submitting the consultation.` }, { status: 400 });
    }
    normalizedVitals[key] = value;
  }

  const grantRef = db.collection('access_grants').doc(grantId);
  const grantSnap = await grantRef.get();
  const grant = grantSnap.data();
  const grantExpiry = Date.parse(String(grant?.expiresAt || ''));
  if (!grantSnap.exists || grant?.doctor_uid !== user.id || grant?.status !== 'active' || !Number.isFinite(grantExpiry) || grantExpiry <= Date.now() || !Array.isArray(grant?.scopes) || !grant.scopes.includes('add_records')) {
    return NextResponse.json({ error: 'This patient permission does not allow record submission or has expired.' }, { status: 403 });
  }
  if (grant.uin && uin !== grant.uin) return NextResponse.json({ error: 'The submitted UIN does not match this patient permission.' }, { status: 403 });
  const patientUid = String(grant.patient_uid || '');
  if (!patientUid) return NextResponse.json({ error: 'Patient permission is missing its patient link.' }, { status: 403 });

  const recordRef = db.collection('mock_abdm_records').doc();
  const patientRecordRef = db.collection('health_records').doc();
  const auditRef = db.collection('access_audit').doc();
  const latestGrant = await grantRef.get();
  const latestGrantData = latestGrant.data();
  const latestExpiry = Date.parse(String(latestGrantData?.expiresAt || ''));
  if (!latestGrant.exists || latestGrantData?.doctor_uid !== user.id || latestGrantData?.status !== 'active' || !Number.isFinite(latestExpiry) || latestExpiry <= Date.now() || !Array.isArray(latestGrantData?.scopes) || !latestGrantData.scopes.includes('add_records')) {
    return NextResponse.json({ error: 'Patient access expired before submission.' }, { status: 403 });
  }
  const now = new Date().toISOString();
  const complaints = Array.isArray(clinicalForm.complaints) ? clinicalForm.complaints.filter((item: unknown) => typeof item === 'string') : [];
  const medications = Array.isArray(clinicalForm.medications) ? clinicalForm.medications.filter((item: unknown) => item && typeof item === 'object') as Record<string, string>[] : [];
  const followUpAndLabs = Array.isArray(clinicalForm.followUpAndLabs) ? clinicalForm.followUpAndLabs.filter((item: unknown) => item && typeof item === 'object') as Record<string, unknown>[] : [];
  const summary = [
    `Vitals: BP ${normalizedVitals.systolicBp}/${normalizedVitals.diastolicBp} mmHg; temperature ${normalizedVitals.temperatureC} °C; SpO₂ ${normalizedVitals.oxygenSaturation}%; pulse ${normalizedVitals.pulseBpm} bpm; respiratory rate ${normalizedVitals.respiratoryRate}/min.`,
    complaints.length ? `Complaints: ${complaints.join(', ')}` : '',
    medications.length ? `Medication plan: ${medications.map(medication => [medication.name, medication.dosage, medication.frequency, medication.timing, medication.duration].filter(Boolean).join(' ')).join('; ')}` : '',
    followUpAndLabs.length ? `Follow-up and tests: ${followUpAndLabs.map(item => [item.condition, Array.isArray(item.tests) ? item.tests.join(', ') : item.tests].filter(Boolean).join(': ')).join('; ')}` : '',
    typeof clinicalForm.clinicalNotes === 'string' ? clinicalForm.clinicalNotes.trim().slice(0, 3000) : '',
  ].filter(Boolean).join('\n').slice(0, 5000);
  const patientProfile = await db.collection('user_profiles').doc(patientUid).get();
  if (!patientProfile.exists) return NextResponse.json({ error: 'Patient profile is unavailable.' }, { status: 404 });
  const batch = db.batch();
  batch.create(recordRef, {
    uin: grant.uin || grantId,
    patient_uid: patientUid,
    doctor_id: user.id,
    doctor_name: docSnap.data()?.fullName || null,
    record_type: 'consultation',
    clinicalForm,
    fhir: {
      resourceType: 'Bundle',
      type: 'document',
      timestamp: new Date().toISOString(),
      entry: [],
    },
    createdAt: now,
    source: 'doctor_portal',
  });
  batch.create(patientRecordRef, {
    user_id: patientUid,
    userId: patientUid,
    source: 'clinic',
    simulated: false,
    created_by: user.id,
    doctor_id: user.id,
    doctor_display_id: docSnap.data()?.doctorId || null,
    resource_type: 'Visit note',
    type: 'Visit note',
    title: 'Doctor consultation',
    summary: summary || 'A clinician submitted a consultation note.',
    record_date: now,
    date: now,
    clinicalForm: { ...clinicalForm, vitals: normalizedVitals },
    vitalSigns: normalizedVitals,
    createdAt: now,
    privacyTier: 'general',
    fhir: { resourceType: 'DocumentReference', status: 'current', description: 'Doctor consultation', date: now },
    created_at: now,
  });
  batch.create(auditRef, {
    patient_uid: patientUid,
    doctor_uid: user.id,
    doctorId: user.id,
    event: 'doctor_submitted_record',
    hospital_id: docSnap.data()?.createdByHospital === true ? (docSnap.data()?.hospitalId || process.env.HOSPITAL_ID || 'zymore-demo-hospital') : null,
    actor_uid: user.id,
    recordId: recordRef.id,
    patientRecordId: patientRecordRef.id,
    grantId: grantId || null,
    createdAt: now,
  });
  await batch.commit();

  return NextResponse.json({ success: true, recordId: recordRef.id, patientRecordId: patientRecordRef.id });
}
