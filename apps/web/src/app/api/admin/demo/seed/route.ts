import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const doctor = { email: 'demo.doctor@example.com', password: 'DemoDoctor!2026', name: 'Dr. Mira Sen', specialty: 'Medical Oncology', registrationNumber: 'DEMO-MCI-2048', registrationCouncil: 'Demo Medical Council', doctorId: 'ZMD-DEMO-ONCOLOGY' };
const patients = [
  { email: 'demo.patient.cancer@example.com', password: 'DemoPatient!2026', name: 'Ananya Rao', dob: '1968-04-12', history: 'Synthetic oncology case: breast cancer diagnosed in 2024. Post-surgical follow-up; treatment history includes adjuvant therapy. This is fictional demo content.', treatment: 'Oncology follow-up; clinician plan recommends CBC and liver function tests before the next visit.', records: [['Pathology report', 'Synthetic pathology summary: invasive ductal carcinoma, fictional case, dated 2024-08-11.'], ['CBC result', 'Synthetic CBC for demo review. Values are illustrative and not for clinical use.'], ['Oncology visit note', 'Fictional follow-up: clinician recommends repeat blood work before next appointment.']] },
  { email: 'demo.patient.diabetes@example.com', password: 'DemoPatient!2026', name: 'Rohan Mehta', dob: '1975-09-03', history: 'Synthetic complex history: type 2 diabetes, hypertension, and chronic kidney disease stage 2. Fictional case for investor demo.', treatment: 'Metformin (simulated), blood pressure monitoring; clinician note suggests HbA1c and renal panel.', records: [['HbA1c report', 'Synthetic HbA1c 7.4% from fictional demo timeline.'], ['Renal panel', 'Synthetic creatinine and eGFR values for UI demonstration only.'], ['Medication review', 'Fictional medication reconciliation note.']] },
  { email: 'demo.patient.cardiac@example.com', password: 'DemoPatient!2026', name: 'Leela Nair', dob: '1959-01-27', history: 'Synthetic complex history: coronary artery disease, prior stent, dyslipidemia, and hypothyroidism. Fictional case.', treatment: 'Cardiology follow-up; simulated statin and thyroid replacement. Clinician recommends lipid panel.', records: [['Discharge summary', 'Synthetic cardiac admission summary, dated 2023-06-19.'], ['Lipid panel', 'Synthetic LDL and total cholesterol values for demonstration only.'], ['Cardiology note', 'Fictional follow-up note: medication review and repeat lipid panel.']] },
];

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Staff review access is not enabled for this account.' }, { status: 403 });
  try {
    const [{ getFirebaseAdminDb }, { getFirebaseAdminAuth }] = await Promise.all([import('@/lib/firebaseAdmin'), import('@/lib/firebaseAdmin')]);
    const db = getFirebaseAdminDb();
    const auth = getFirebaseAdminAuth();
    const now = new Date().toISOString();
    async function ensureAccount(email: string, password: string, displayName: string) {
      try { const existing = await auth.getUserByEmail(email); return await auth.updateUser(existing.uid, { password, displayName, emailVerified: true }); }
      catch { return auth.createUser({ email, password, displayName, emailVerified: true }); }
    }
    const docUser = await ensureAccount(doctor.email, doctor.password, doctor.name);
    const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
    await db.collection('doctor_profiles').doc(docUser.uid).set({ user_id: docUser.uid, doctorId: doctor.doctorId, fullName: doctor.name, specialty: doctor.specialty, registrationNumber: doctor.registrationNumber, registrationCouncil: doctor.registrationCouncil, hprId: 'DEMO-ABDM-HPR-001', verificationStatus: 'verified', is_demo: true, verifiedForDemo: true, createdByHospital: true, hospitalId, createdAt: now, reviewedAt: now, reviewerUid: user.id }, { merge: true });
    const patientUsers = await Promise.all(patients.map(patient => ensureAccount(patient.email, patient.password, patient.name)));
    const batch = db.batch();
    const patientIds: string[] = [];
    patients.forEach((patient, index) => {
      const uid = patientUsers[index].uid; patientIds.push(uid);
      batch.set(db.collection('user_profiles').doc(uid), { user_id: uid, displayName: patient.name, dateOfBirth: patient.dob, heightCm: 164, weightKg: 67, bloodGroup: 'O+', medicalHistory: patient.history, dentalHistory: 'No reported concerns (synthetic).', currentTreatments: patient.treatment, hasAbha: 'yes', abhaStatus: 'simulated_demo', abhaNumber: `DEMO-ABHA-${index + 1}`, isComplete: true, healthDataConsentAt: now, aiConsent: true, consents: { doctorSharing: true, aiSummaries: true }, documentOcrConsent: false, voiceTranscriptionConsent: true, voiceTranscriptionConsentAt: now, marketplaceConsent: true, is_demo: true, updatedAt: now, createdAt: now }, { merge: true });
      const uin = `HOSP-UIN-DEMO-${String(index + 1).padStart(4, '0')}`;
      const hospitalVisitDate = new Date(Date.now() - (index + 1) * 86400000 * 4).toISOString();
      const demoPhone = `+91-90000000${String(index + 1).padStart(2, '0')}`;
      batch.set(db.collection('hospital_uin_map').doc(uin), { uin, patientName: patient.name, phone: demoPhone, abhaId: `DEMO-ABHA-${index + 1}`, abhaStatus: 'simulated_demo', visitReason: patient.history.slice(0, 180), assignedDoctorUid: docUser.uid, assignedDoctorId: doctor.doctorId, assignedDoctorName: doctor.name, hospitalId, identitySharing: 'hospital_emr_only', aiProcessing: false, is_demo: true, createdAt: hospitalVisitDate, createdBy: user.id, status: 'active' }, { merge: true });
      batch.set(db.collection('mock_abdm_records').doc(`demo-hospital-encounter-${index + 1}`), { uin, patient_name: patient.name, patient_abha_id: `DEMO-ABHA-${index + 1}`, patient_phone: demoPhone, assigned_doctor_uid: docUser.uid, assigned_doctor_id: doctor.doctorId, assigned_doctor_name: doctor.name, hospital_name: 'Zymore Partner Hospital', hospital_id: hospitalId, doctor_id: docUser.uid, record_type: 'consultation', summary: `Synthetic hospital encounter for demonstration. ${patient.treatment}`, clinicalForm: { clinicalNotes: 'Synthetic example only; not a real patient encounter.', vitals: { systolicBp: 120 + index, diastolicBp: 78, temperatureC: 36.8, oxygenSaturation: 98, pulseBpm: 72 + index, respiratoryRate: 16 } }, encounter_date: hospitalVisitDate, createdAt: hospitalVisitDate, source: 'hospital_emr', simulated: true, is_demo: true }, { merge: true });
      patient.records.forEach(([title, summary], recordIndex) => {
        const id = `demo-${uid}-${recordIndex}`;
        batch.set(db.collection('health_records').doc(id), { user_id: uid, source: 'mock_abdm', simulated: true, is_demo: true, resource_type: recordIndex === 1 ? 'Observation' : 'DiagnosticReport', title, summary, record_date: new Date(Date.now() - (recordIndex + 1) * 86400000 * 45).toISOString(), fhir_bundle_id: `demo-history-${index + 1}`, created_at: now }, { merge: true });
      });
      const grantId = createHash('sha256').update(`zymore-investor-demo-share:${uid}`).digest('hex').slice(0, 20);
      const grant = db.collection('access_grants').doc(grantId);
      batch.set(grant, { patient_uid: uid, doctor_uid: docUser.uid, doctorId: doctor.doctorId, doctorName: doctor.name, scopes: ['profile', 'history', 'records', 'add_records', 'manage_prescriptions'], status: 'active', createdAt: now, expiresAt: new Date(Date.now() + 3650 * 86400000).toISOString(), createdBy: 'demo_seed', is_demo: true }, { merge: true });
      batch.set(db.collection('access_grants').doc(`demo-share-${uid}`), { status: 'revoked', is_demo: true, revokedAt: now }, { merge: true });
    });
    for (const datasetId of ['demo-cardiology', 'demo-diabetes', 'demo-respiratory']) batch.set(db.collection('abdm_demo_grants').doc(`${docUser.uid}__${datasetId}`), { doctor_uid: docUser.uid, doctorId: doctor.doctorId, doctorName: doctor.name, dataset_id: datasetId, status: 'active', assigned_by: user.id, assigned_at: now, is_demo: true }, { merge: true });
    await batch.commit();
    await db.collection('access_audit').add({ event: 'investor_demo_seeded', actor_uid: user.id, doctor_uid: docUser.uid, patient_uids: patientIds, createdAt: now });
    return NextResponse.json({ seeded: true, accounts: [{ role: 'doctor', email: doctor.email, password: doctor.password }, ...patients.map(patient => ({ role: 'patient', email: patient.email, password: patient.password }))], notice: 'Synthetic investor demo accounts, hospital UINs, encounter history, shares, and ABDM demo assignments are ready. ABDM registration is simulated.' });
  } catch (error) {
    console.error('Investor demo seed failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not seed the investor demo accounts.' }, { status: 500 });
  }
}
