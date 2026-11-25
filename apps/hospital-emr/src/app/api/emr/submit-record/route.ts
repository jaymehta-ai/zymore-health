import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital Data Manager access is required.' }, { status: 403 });

  const body = await request.json();
  const { uin, clinicalForm, hospitalName } = body;
  if (!uin || !clinicalForm) return NextResponse.json({ error: 'uin and clinicalForm are required.' }, { status: 400 });
  const vitalRanges: Record<string, [number, number]> = { systolicBp: [1, 300], diastolicBp: [1, 200], temperatureC: [20, 50], oxygenSaturation: [0, 100], pulseBpm: [1, 300], respiratoryRate: [1, 100] };
  const rawVitals = clinicalForm.vitals && typeof clinicalForm.vitals === 'object' ? clinicalForm.vitals as Record<string, unknown> : {};
  const vitals: Record<string, number> = {};
  for (const [key, [min, max]] of Object.entries(vitalRanges)) {
    const value = Number(rawVitals[key]);
    if (rawVitals[key] === undefined || rawVitals[key] === '' || !Number.isFinite(value) || value < min || value > max) return NextResponse.json({ error: `Enter a valid ${key} reading before saving the hospital encounter.` }, { status: 400 });
    vitals[key] = value;
  }

  const db = getFirebaseAdminDb();

  // Look up UIN -> patient identity
  const uinSnap = await db.collection('hospital_uin_map').doc(uin).get();
  if (!uinSnap.exists) return NextResponse.json({ error: 'UIN not found.' }, { status: 404 });

  const patient = uinSnap.data()!;
  const patientName = String(patient.patientName || '');
  const abhaId = typeof patient.abhaId === 'string' ? patient.abhaId : '';
  const doctorUid = String(patient.assignedDoctorUid || '');
  if (!doctorUid) return NextResponse.json({ error: 'Assign this patient to a hospital doctor before recording the encounter.' }, { status: 409 });
  const doctorSnap = await db.collection('doctor_profiles').doc(doctorUid).get();
  const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
  if (!doctorSnap.exists || doctorSnap.data()?.verificationStatus !== 'verified' || doctorSnap.data()?.createdByHospital !== true || (doctorSnap.data()?.hospitalId && doctorSnap.data()?.hospitalId !== hospitalId)) return NextResponse.json({ error: 'The assigned doctor is no longer linked to this hospital.' }, { status: 409 });

  // Build FHIR-shaped bundle
  const fhirBundle = {
    resourceType: 'Bundle',
    type: 'document',
    timestamp: new Date().toISOString(),
    entry: [
      {
        resource: {
          resourceType: 'Patient',
          name: [{ text: patientName }],
          identifier: abhaId ? [{ system: 'https://abha.abdm.gov.in', value: abhaId }] : [],
        },
      },
      {
        resource: {
          resourceType: 'Encounter',
          status: 'finished',
          reasonCode: [{ text: clinicalForm.complaints?.join(', ') || '' }],
          period: { start: new Date().toISOString() },
        },
      },
      ...((clinicalForm.medications || []).map((m: Record<string, string>) => ({
        resource: {
          resourceType: 'MedicationRequest',
          status: 'active',
          medicationCodeableConcept: { text: m.name },
          dosageInstruction: [{ text: `${m.dosage} ${m.frequency} ${m.timing} ${m.duration}`.trim() }],
        },
      }))),
    ],
  };

  const recordRef = db.collection('mock_abdm_records').doc();
  const recordDate = new Date().toISOString();
  const recordType = ['consultation', 'prescription', 'lab_result', 'follow_up'].includes(String(clinicalForm.resourceType)) ? String(clinicalForm.resourceType) : 'consultation';
  const medications = Array.isArray(clinicalForm.medications) ? clinicalForm.medications.filter((item: unknown) => item && typeof item === 'object') : [];
  const complaints = Array.isArray(clinicalForm.complaints) ? clinicalForm.complaints.filter((item: unknown) => typeof item === 'string') : [];
  const linkedRecordSummary = [
    `Vitals: BP ${vitals.systolicBp}/${vitals.diastolicBp} mmHg; temperature ${vitals.temperatureC} °C; SpO₂ ${vitals.oxygenSaturation}%; pulse ${vitals.pulseBpm} bpm; respiratory rate ${vitals.respiratoryRate}/min.`,
    complaints.length ? `Complaints: ${complaints.join(', ')}` : '',
    medications.length ? `Medication plan: ${medications.map((medication: Record<string, string>) => [medication.name, medication.dosage, medication.frequency, medication.timing, medication.duration].filter(Boolean).join(' ')).join('; ')}` : '',
    typeof clinicalForm.clinicalNotes === 'string' ? clinicalForm.clinicalNotes.slice(0, 3000) : '',
  ].filter(Boolean).join('\n').slice(0, 5000);
  await recordRef.set({
    patient_abha_id: abhaId || null,
    patient_name: patientName,
    patient_phone: patient.phone || null,
    uin,
    assigned_doctor_uid: doctorUid,
    assigned_doctor_id: doctorSnap.data()?.doctorId || null,
    assigned_doctor_name: doctorSnap.data()?.fullName || null,
    hospital_name: hospitalName || 'Zymore Partner Hospital',
    hospital_id: hospitalId,
    doctor_id: doctorUid,
    submitted_by: user.id,
    record_type: recordType,
    summary: linkedRecordSummary,
    encounter_date: recordDate,
    fhir: fhirBundle,
    clinicalForm,
    vitalSigns: vitals,
    createdAt: recordDate,
    source: 'hospital_emr',
  });

  let patientLinked = false;
  if (abhaId) {
    const matchingProfiles = await db.collection('user_profiles').where('abhaNumber', '==', abhaId).limit(2).get();
    if (matchingProfiles.size === 1) {
      const patientUid = matchingProfiles.docs[0].id;
      const grants = await db.collection('access_grants').where('patient_uid', '==', patientUid).where('status', '==', 'active').get();
      for (const grantDoc of grants.docs) {
        const grant = grantDoc.data();
        const expiresAt = Date.parse(String(grant.expiresAt || ''));
        if (grant.doctor_uid !== doctorUid || !Number.isFinite(expiresAt) || expiresAt <= Date.now() || !Array.isArray(grant.scopes) || !grant.scopes.includes('records') || !grant.scopes.includes('add_records')) continue;
        const doctor = await db.collection('doctor_profiles').doc(String(grant.doctor_uid || '')).get();
        if (!doctor.exists || doctor.data()?.verificationStatus !== 'verified' || doctor.data()?.createdByHospital !== true || (doctor.data()?.hospitalId && doctor.data()?.hospitalId !== hospitalId)) continue;

        const patientRecordRef = db.collection('health_records').doc();
        const batch = db.batch();
        batch.set(patientRecordRef, {
          user_id: patientUid,
          userId: patientUid,
          source: 'clinic',
          simulated: true,
          created_by: user.id,
          doctor_id: grant.doctor_uid,
          doctor_name: doctor.data()?.fullName || null,
          resource_type: recordType,
          type: recordType,
          title: `Hospital ${recordType.replace('_', ' ')} report`,
          summary: linkedRecordSummary || 'Hospital consultation report added to the patient vault.',
          record_date: recordDate,
          date: recordDate,
          created_at: recordDate,
          createdAt: recordDate,
          privacyTier: 'general',
          aiEnabled: matchingProfiles.docs[0].data().aiConsent === true,
          clinicalForm,
          fhir: fhirBundle,
        });
        batch.update(recordRef, { linked_patient_uid: patientUid, patient_record_id: patientRecordRef.id });
        batch.create(db.collection('access_audit').doc(), { event: 'hospital_record_added_to_patient_vault', patient_uid: patientUid, doctor_uid: grant.doctor_uid, grant_id: grantDoc.id, record_id: patientRecordRef.id, actor_uid: user.id, createdAt: new Date().toISOString() });
        await batch.commit();
        patientLinked = true;
        break;
      }
    }
  }

  return NextResponse.json({ success: true, recordId: recordRef.id, patientLinked, notice: patientLinked ? 'Record was added to the patient vault under their active share.' : 'Saved to the hospital demo record store. No matching patient account with an active hospital doctor share was found, so it was not copied to a patient vault.' });
}
