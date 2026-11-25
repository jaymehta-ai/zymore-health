import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  try {
    const body = await request.json();
    const identifier = typeof body.identifier === 'string' ? body.identifier.replace(/\D/g, '') : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
    if (identifier.length !== 12 || reason.length < 10) return NextResponse.json({ error: 'Enter the linked 12-digit identifier and an emergency reason of at least 10 characters.' }, { status: 400 });
    const salt = process.env.EMERGENCY_ID_SALT;
    if (!salt) return NextResponse.json({ error: 'Emergency lookup is not configured.' }, { status: 503 });
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const doctor = await db.collection('doctor_profiles').doc(user.id).get();
    if (doctor.data()?.verificationStatus !== 'verified') return NextResponse.json({ error: 'Verified doctor access is required.' }, { status: 403 });
    const hash = createHash('sha256').update(`${salt}:${identifier}`).digest('hex');
    const match = await db.collection('user_profiles').where('emergencyIdHash', '==', hash).limit(1).get();
    const patientDoc = match.docs.find(doc => doc.data().emergencyAccessOptIn === true);
    if (!patientDoc) return NextResponse.json({ error: 'No opted-in demo emergency profile matched.' }, { status: 404 });
    const patient = patientDoc.data();
    const [records, insight] = await Promise.all([
      db.collection('health_records').where('user_id', '==', patientDoc.id).get(),
      db.collection('ai_insights').doc(patientDoc.id).get(),
    ]);
    const lockedOrAiDisabled = records.docs.some(doc => doc.data().privacyTier === 'locked' || doc.data().aiEnabled === false);
    const visibleRecords = records.docs.filter(doc => doc.data().privacyTier !== 'locked' && doc.data().aiEnabled !== false);
    const criticalFlags = visibleRecords.flatMap(doc => {
      const record = doc.data();
      const flags = record.ocr_extraction?.lab_variances;
      return Array.isArray(flags) ? flags.filter((item: { status?: string }) => item.status === 'critical').map((item: Record<string, unknown>) => ({ recordTitle: String(record.title || 'Lab report'), parameter: String(item.parameter || ''), observedValue: String(item.observedValue || ''), unit: String(item.unit || ''), referenceRange: String(item.referenceRange || '') })) : [];
    });
    const now = new Date().toISOString();
    await db.collection('access_audit').add({ event: 'EMERGENCY_PULL', priority: 'high', doctor_uid: user.id, doctorId: doctor.data()?.doctorId, patient_uid: patientDoc.id, reason, createdAt: now });
    return NextResponse.json({ result: { bloodGroup: patient.bloodGroup || 'Unknown', allergies: patient.allergies || 'Not recorded', medicalHistory: patient.medicalHistory || '', currentTreatments: patient.currentTreatments || '', cachedSummary: lockedOrAiDisabled ? '' : String(insight.data()?.patient_summary || ''), criticalFlags }, simulated: true });
  } catch (error) {
    console.error('Emergency lookup failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not complete emergency lookup.' }, { status: 500 });
  }
}
