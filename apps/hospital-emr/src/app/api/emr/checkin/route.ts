import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital staff access is required.' }, { status: 403 });

  const body = await request.json();
  const { patientName, abhaId, phone, visitReason, abhaAction, simulatedAbhaConsent, assignedDoctorUid } = body;
  if (!patientName || !visitReason) return NextResponse.json({ error: 'patientName and visitReason are required.' }, { status: 400 });
  if (typeof assignedDoctorUid !== 'string' || !assignedDoctorUid.trim()) return NextResponse.json({ error: 'Assign this patient to a hospital doctor.' }, { status: 400 });
  if (!['existing', 'create_demo', 'skip'].includes(abhaAction)) return NextResponse.json({ error: 'Choose whether the patient has an ABHA ID, wants a simulated demo ID, or wants to skip.' }, { status: 400 });
  if (abhaAction === 'existing' && (typeof abhaId !== 'string' || !abhaId.trim())) return NextResponse.json({ error: 'Enter the patient’s existing ABHA ID or choose another option.' }, { status: 400 });
  if (abhaAction === 'create_demo' && simulatedAbhaConsent !== true) return NextResponse.json({ error: 'Patient consent is required to create a simulated demo ID.' }, { status: 400 });

  const db = getFirebaseAdminDb();
  const doctorSnap = await db.collection('doctor_profiles').doc(assignedDoctorUid).get();
  const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
  if (!doctorSnap.exists || doctorSnap.data()?.verificationStatus !== 'verified' || doctorSnap.data()?.createdByHospital !== true || (doctorSnap.data()?.hospitalId && doctorSnap.data()?.hospitalId !== hospitalId)) {
    return NextResponse.json({ error: 'Choose a verified doctor linked to this hospital.' }, { status: 400 });
  }
  const counterRef = db.collection('hospital_meta').doc('uin_counter');

  const uin = await db.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef);
    const current = snap.exists ? (snap.data()!.count as number) : 0;
    const next = current + 1;
    tx.set(counterRef, { count: next }, { merge: true });
    return 'HOSP-UIN-' + String(next).padStart(4, '0');
  });

  const simulatedAbhaId = abhaAction === 'create_demo'
    ? `ZYMORE-DEMO-ABHA-${randomBytes(6).toString('hex').toUpperCase()}`
    : null;
  const resolvedAbhaId = simulatedAbhaId || (abhaAction === 'existing' ? String(abhaId).trim() : null);
  const abhaStatus = simulatedAbhaId ? 'simulated_demo' : (resolvedAbhaId ? 'existing_user_provided' : 'not_provided');

  const uinDoc = db.collection('hospital_uin_map').doc(uin);
  const batch = db.batch();
  batch.set(uinDoc, {
    uin,
    patientName: String(patientName).trim(),
    abhaId: resolvedAbhaId,
    abhaStatus,
    abhaConsentAt: simulatedAbhaId ? new Date().toISOString() : null,
    phone: typeof phone === 'string' ? phone.trim() || null : null,
    visitReason: String(visitReason).trim(),
    assignedDoctorUid,
    assignedDoctorId: doctorSnap.data()?.doctorId || null,
    assignedDoctorName: doctorSnap.data()?.fullName || 'Hospital doctor',
    hospitalId,
    identitySharing: 'hospital_emr_only',
    aiProcessing: false,
    createdAt: new Date().toISOString(),
    createdBy: user.id,
    status: 'active',
  });

  if (simulatedAbhaId) {
    // Synthetic registry for the hospital demo only. This never calls ABDM or issues a real ABHA.
    batch.set(db.collection('mock_abha_registry').doc(simulatedAbhaId), {
      demoAbhaId: simulatedAbhaId,
      linkedUin: uin,
      status: 'simulated_demo',
      consentedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      createdBy: user.id,
      isDemo: true,
    });
  }
  await batch.commit();

  return NextResponse.json({ uin, uinId: uin, abhaId: resolvedAbhaId, abhaStatus, assignedDoctorName: doctorSnap.data()?.fullName || 'Hospital doctor' });
}
