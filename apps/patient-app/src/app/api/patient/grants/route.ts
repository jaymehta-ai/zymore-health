import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  const db = getFirebaseAdminDb();
  const snap = await db.collection('access_grants')
    .where('patient_uid', '==', user.id)
    .orderBy('createdAt', 'desc')
    .get();
  const grants = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ grants });
}

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid sharing request.' }, { status: 400 }); }
  const doctorId = typeof body.doctorId === 'string' ? body.doctorId.trim().toUpperCase() : '';
  const allowedScopes = new Set(['profile', 'history', 'records', 'add_records', 'manage_prescriptions']);
  const scopes = Array.isArray(body.scopes) ? [...new Set(body.scopes.filter((scope): scope is string => typeof scope === 'string' && allowedScopes.has(scope)))] : [];
  const durationHours = Number(body.durationHours);
  if (!/^ZMD-[A-Z0-9]{6,12}$/.test(doctorId) || scopes.length === 0 || (scopes.includes('manage_prescriptions') && !scopes.includes('records')) || !Number.isInteger(durationHours) || durationHours < 1 || durationHours > 168) return NextResponse.json({ error: 'Choose a valid doctor ID, compatible permissions, and a duration between 1 and 168 hours.' }, { status: 400 });

  const db = getFirebaseAdminDb();
  const patientProfile = await db.collection('user_profiles').doc(user.id).get();
  if (!patientProfile.data()?.isComplete || !patientProfile.data()?.consents?.doctorSharing) return NextResponse.json({ error: 'Complete your profile and opt in to doctor sharing before granting access.' }, { status: 403 });

  // Find doctor by doctorId field
  const docSnap = await db.collection('doctor_profiles').where('doctorId', '==', doctorId).limit(1).get();
  if (docSnap.empty) return NextResponse.json({ error: 'Doctor not found.' }, { status: 404 });
  const doctorDoc = docSnap.docs[0];
  if (doctorDoc.data().verificationStatus !== 'verified') return NextResponse.json({ error: 'Doctor is not yet verified.' }, { status: 403 });

  const expiresAt = new Date(Date.now() + durationHours * 3600000).toISOString();
  const grantRef = db.collection('access_grants').doc();
  const grant = {
    id: grantRef.id,
    patient_uid: user.id,
    doctor_uid: doctorDoc.id,
    doctorId,
    scopes,
    durationHours,
    expiresAt,
    status: 'active',
    createdAt: new Date().toISOString(),
  };
  const batch = db.batch();
  batch.create(grantRef, grant);
  batch.create(db.collection('access_audit').doc(), { patient_uid: user.id, doctor_uid: doctorDoc.id, doctorId, event: 'grant_created', grant_id: grantRef.id, scopes, expiresAt, actor_uid: user.id, createdAt: new Date().toISOString() });
  await batch.commit();

  return NextResponse.json({ grant });
}

export async function DELETE(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  let grantId = '';
  try { grantId = String((await request.json()).grantId || ''); } catch { return NextResponse.json({ error: 'Invalid permission ID.' }, { status: 400 }); }
  if (!/^[A-Za-z0-9]{20}$/.test(grantId)) return NextResponse.json({ error: 'Invalid permission ID.' }, { status: 400 });
  const db = getFirebaseAdminDb();
  const snap = await db.collection('access_grants').doc(grantId).get();
  if (!snap.exists || snap.data()?.patient_uid !== user.id) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  const now = new Date().toISOString();
  const batch = db.batch();
  batch.update(db.collection('access_grants').doc(grantId), { status: 'revoked', revokedAt: now });
  batch.create(db.collection('access_audit').doc(), { patient_uid: user.id, doctor_uid: snap.data()?.doctor_uid, doctorId: snap.data()?.doctorId, event: 'grant_revoked', grant_id: grantId, actor_uid: user.id, createdAt: now });
  await batch.commit();

  return NextResponse.json({ success: true });
}
