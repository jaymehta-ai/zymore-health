import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  try {
    const body = await request.json();
    const grantId = typeof body.grantId === 'string' ? body.grantId : '';
    const kind = body.kind;
    if (!/^[A-Za-z0-9_-]{1,256}$/.test(grantId) || !['lab', 'medicine'].includes(kind)) return NextResponse.json({ error: 'Choose a valid demo service request.' }, { status: 400 });
    const city = typeof body.city === 'string' ? body.city.trim().slice(0, 100) : '';
    const pincode = typeof body.pincode === 'string' ? body.pincode.trim() : '';
    if (!city || !/^\d{6}$/.test(pincode) || !['1', '2', '3', '4'].includes(String(body.cityTier))) return NextResponse.json({ error: 'Add the demo delivery city, six-digit pincode, and tier 1–4.' }, { status: 400 });
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const [doctor, grant] = await Promise.all([db.collection('doctor_profiles').doc(user.id).get(), db.collection('access_grants').doc(grantId).get()]);
    const grantExpiry = Date.parse(String(grant.data()?.expiresAt || ''));
    if (doctor.data()?.verificationStatus !== 'verified' || grant.data()?.doctor_uid !== user.id || grant.data()?.status !== 'active' || !Number.isFinite(grantExpiry) || grantExpiry <= Date.now()) return NextResponse.json({ error: 'Active patient access is required.' }, { status: 403 });
    const now = new Date().toISOString();
    const ref = db.collection('demo_service_requests').doc();
    const data = { kind, status: 'demo_requested', orderStatus: 'request_received', patient_uid: grant.data()?.patient_uid, doctor_uid: user.id, grant_id: grantId, note: String(body.note || '').slice(0, 500), delivery: { city, pincode, cityTier: Number(body.cityTier) }, is_demo: true, createdAt: now, updatedAt: now };
    await ref.set(data);
    await db.collection('access_audit').add({ event: `demo_${kind}_request_created`, patient_uid: data.patient_uid, doctor_uid: user.id, grant_id: grantId, request_id: ref.id, actor_uid: user.id, createdAt: now });
    return NextResponse.json({ request: { id: ref.id, ...data }, notice: kind === 'lab' ? 'Demo lab request created. No appointment was booked.' : 'Demo medicine request created. No medicine was ordered.' }, { status: 201 });
  } catch (error) {
    console.error('Demo care request failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not create the demo request.' }, { status: 500 });
  }
}
