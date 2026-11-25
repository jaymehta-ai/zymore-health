import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

function ageFrom(dateOfBirth: unknown) {
  if (typeof dateOfBirth !== 'string' || !dateOfBirth) return null;
  const birth = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (!Number.isFinite(birth.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  if (now.getUTCMonth() < birth.getUTCMonth() || (now.getUTCMonth() === birth.getUTCMonth() && now.getUTCDate() < birth.getUTCDate())) age--;
  return age;
}

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  const grantId = request.nextUrl.searchParams.get('grantId') || '';
  if (!/^[A-Za-z0-9]{20}$/.test(grantId)) return NextResponse.json({ error: 'Invalid patient permission.' }, { status: 400 });

  const db = getFirebaseAdminDb();
  const doctorSnap = await db.collection('doctor_profiles').doc(user.id).get();
  if (!doctorSnap.exists || doctorSnap.data()?.verificationStatus !== 'verified') return NextResponse.json({ error: 'A verified doctor profile is required.' }, { status: 403 });
  const grantRef = db.collection('access_grants').doc(grantId);
  const grantSnap = await grantRef.get();
  const grant = grantSnap.data();
  const expiry = Date.parse(String(grant?.expiresAt || ''));
  if (!grantSnap.exists || grant?.doctor_uid !== user.id || grant.status !== 'active' || !Number.isFinite(expiry) || expiry <= Date.now()) return NextResponse.json({ error: 'This patient permission is unavailable or expired.' }, { status: 403 });

  const patientUid = String(grant.patient_uid || '');
  const profileSnap = await db.collection('user_profiles').doc(patientUid).get();
  if (!profileSnap.exists) return NextResponse.json({ error: 'Patient profile is unavailable.' }, { status: 404 });
  const profile = profileSnap.data()!;
  const scopes = new Set<string>(Array.isArray(grant.scopes) ? grant.scopes : []);
  const result: Record<string, unknown> = {};
  result.voiceTranscriptionConsent = profile.voiceTranscriptionConsent === true;
  if (scopes.has('profile')) result.profile = { displayName: profile.displayName || 'Patient', age: ageFrom(profile.dateOfBirth), bloodGroup: profile.bloodGroup || 'Not recorded' };
  if (scopes.has('history')) result.history = { medicalHistory: profile.medicalHistory || '', allergies: profile.allergies || '', currentTreatments: profile.currentTreatments || '' };
  if (profile.aiConsent === true && (scopes.has('history') || scopes.has('records'))) {
    const insight = await db.collection('ai_insights').doc(patientUid).get();
    result.aiSummary = String(insight.data()?.patient_summary || '');
    result.aiSummaryGeneratedAt = insight.data()?.generated_at || null;
  }
  if (scopes.has('records')) {
    const [canonical, legacy] = await Promise.all([
      db.collection('health_records').where('user_id', '==', patientUid).limit(100).get(),
      db.collection('health_records').where('userId', '==', patientUid).limit(100).get(),
    ]);
    const docs = new Map([...canonical.docs, ...legacy.docs].map(doc => [doc.id, doc]));
    result.records = [...docs.values()].map(doc => {
      const record = doc.data();
      return { id: doc.id, title: record.title || 'Health record', summary: record.summary || '', record_date: record.record_date || record.date || record.created_at || record.createdAt || '', source: record.source || '', simulated: record.simulated === true, clinicalForm: record.clinicalForm || null, vitalSigns: record.vitalSigns || null, hospitalAmendments: Array.isArray(record.hospitalAmendments) ? record.hospitalAmendments : [], privacyTier: record.privacyTier || 'general' };
    })
      .filter(record => record.privacyTier !== 'locked' && (record.privacyTier !== 'private' || scopes.has('private_records')))
      .sort((a, b) => String(b.record_date).localeCompare(String(a.record_date)))
      .slice(0, 100);
  }

  await db.collection('access_audit').add({ event: 'patient_data_viewed', patient_uid: patientUid, doctor_uid: user.id, doctorId: doctorSnap.data()?.doctorId, grant_id: grantId, scopes: [...scopes], actor_uid: user.id, createdAt: new Date().toISOString() });
  const latest = await grantRef.get();
  const latestExpiry = Date.parse(String(latest.data()?.expiresAt || ''));
  if (!latest.exists || latest.data()?.status !== 'active' || !Number.isFinite(latestExpiry) || latestExpiry <= Date.now()) return NextResponse.json({ error: 'Patient access was revoked or expired.' }, { status: 403 });
  return NextResponse.json({ patient: result, grant: { id: grantId, scopes: [...scopes], expiresAt: grant.expiresAt } });
}
