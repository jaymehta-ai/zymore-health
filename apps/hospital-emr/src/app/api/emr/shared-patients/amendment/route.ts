import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

type Medication = { name: string; dosage: string; frequency: string; timing: string; duration: string };

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital staff access is required.' }, { status: 403 });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid amendment request.' }, { status: 400 }); }
  const grantId = typeof body.grantId === 'string' ? body.grantId : '';
  const recordId = typeof body.recordId === 'string' ? body.recordId : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
  const medications = Array.isArray(body.medications) ? body.medications.map(item => {
    const medication = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    return { name: String(medication.name || '').trim(), dosage: String(medication.dosage || '').trim(), frequency: String(medication.frequency || '').trim(), timing: String(medication.timing || '').trim(), duration: String(medication.duration || '').trim() };
  }) as Medication[] : [];
  if (!/^[A-Za-z0-9]{20}$/.test(grantId) || !recordId || recordId.includes('/') || reason.length < 10 || !medications.length || medications.some(m => !m.name || !m.dosage || !m.frequency || !m.timing || !m.duration)) {
    return NextResponse.json({ error: 'Provide an active permission, a complete medication plan, and an amendment reason of at least 10 characters.' }, { status: 400 });
  }

  const db = getFirebaseAdminDb();
  const grantRef = db.collection('access_grants').doc(grantId);
  const grantSnap = await grantRef.get();
  const grant = grantSnap.data();
  const expiry = Date.parse(String(grant?.expiresAt || ''));
  const scopes = Array.isArray(grant?.scopes) ? grant.scopes : [];
  if (!grantSnap.exists || grant?.status !== 'active' || !Number.isFinite(expiry) || expiry <= Date.now() || !scopes.includes('records') || !scopes.includes('manage_prescriptions')) return NextResponse.json({ error: 'Patient has not shared active record and prescription-amendment access with this doctor.' }, { status: 403 });
  const doctorUid = String(grant.doctor_uid || '');
  const doctorSnap = await db.collection('doctor_profiles').doc(doctorUid).get();
  const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
  if (!doctorSnap.exists || doctorSnap.data()?.createdByHospital !== true || (doctorSnap.data()?.hospitalId && doctorSnap.data()?.hospitalId !== hospitalId)) return NextResponse.json({ error: 'This doctor is not linked to this hospital.' }, { status: 403 });

  const recordRef = db.collection('health_records').doc(recordId);
  const recordSnap = await recordRef.get();
  const record = recordSnap.data();
  if (!recordSnap.exists || (record?.user_id !== grant.patient_uid && record?.userId !== grant.patient_uid) || record?.doctor_id !== doctorUid || record?.source !== 'clinic') return NextResponse.json({ error: 'The shared consultation record was not found.' }, { status: 404 });

  const amendedAt = new Date().toISOString();
  const amendment = { medications, reason, amendedAt, amendedBy: user.id, hospitalId };
  const amended = await db.runTransaction(async transaction => {
    const [currentGrant, current] = await Promise.all([transaction.get(grantRef), transaction.get(recordRef)]);
    const currentGrantData = currentGrant.data();
    const currentExpiry = Date.parse(String(currentGrantData?.expiresAt || ''));
    if (!currentGrant.exists || currentGrantData?.status !== 'active' || currentGrantData?.patient_uid !== grant.patient_uid || currentGrantData?.doctor_uid !== doctorUid || !Number.isFinite(currentExpiry) || currentExpiry <= Date.now() || !Array.isArray(currentGrantData?.scopes) || !currentGrantData.scopes.includes('records') || !currentGrantData.scopes.includes('manage_prescriptions')) return false;
    if (!current.exists || (current.data()?.user_id !== grant.patient_uid && current.data()?.userId !== grant.patient_uid) || current.data()?.doctor_id !== doctorUid || current.data()?.source !== 'clinic') return false;
    const history = Array.isArray(current.data()?.hospitalAmendments) ? current.data()!.hospitalAmendments as Record<string, unknown>[] : [];
    const medicationSummary = medications.map(m => `${m.name} ${m.dosage}, ${m.frequency}, ${m.timing}, ${m.duration}`).join('; ');
    const previousSummary = String(current.data()?.summary || '').split('\n\nHospital prescription amendment:')[0];
    transaction.update(recordRef, {
      hospitalAmendments: [...history, amendment].slice(-20),
      summary: `${previousSummary}\n\nHospital prescription amendment: ${medicationSummary}. Reason: ${reason}`.slice(0, 5000),
    });
    return true;
  });
  if (!amended) return NextResponse.json({ error: 'The patient revoked access or the record changed before the amendment could be saved.' }, { status: 409 });
  await db.collection('access_audit').add({ event: 'hospital_prescription_amended', patient_uid: grant.patient_uid, doctor_uid: doctorUid, grant_id: grantId, record_id: recordId, actor_uid: user.id, hospital_id: hospitalId, reason, createdAt: amendedAt });
  return NextResponse.json({ success: true, amendment });
}
