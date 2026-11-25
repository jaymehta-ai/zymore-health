import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { isDoctorReviewStaff } from '@/lib/adminAccess';
import { MOCK_ABDM_DATABASES, getMockAbdmDataset } from '@/lib/mockAbdm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function grantKey(doctorUid: string, datasetId: string) { return `${doctorUid}__${datasetId}`; }

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Staff review access is not enabled for this account.' }, { status: 403 });
  try {
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const [doctorSnapshot, grantSnapshot] = await Promise.all([
      db.collection('doctor_profiles').where('verificationStatus', '==', 'verified').get(),
      db.collection('abdm_demo_grants').get(),
    ]);
    return NextResponse.json({
      databases: MOCK_ABDM_DATABASES.map(({ bundle: _bundle, ...info }) => info),
      doctors: doctorSnapshot.docs.map(doc => ({ uid: doc.id, fullName: doc.data().fullName || 'Doctor', doctorId: doc.data().doctorId, specialty: doc.data().specialty })),
      grants: grantSnapshot.docs.map(doc => ({ id: doc.id, data: doc.data() })).filter(grant => grant.data.status === 'active').map(({ id, data }) => ({ id, ...data })),
    });
  } catch (error) {
    console.error('ABDM demo access list failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not load ABDM demo access.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Staff review access is not enabled for this account.' }, { status: 403 });
  try {
    const body = await request.json();
    const doctorUid = typeof body.doctorUid === 'string' ? body.doctorUid : '';
    const datasetId = typeof body.datasetId === 'string' ? body.datasetId : '';
    const action = body.action;
    const dataset = getMockAbdmDataset(datasetId);
    if (!/^[A-Za-z0-9:_-]{1,128}$/.test(doctorUid) || !dataset || !['grant', 'revoke'].includes(action)) {
      return NextResponse.json({ error: 'Choose a verified doctor, a demo database, and a valid action.' }, { status: 400 });
    }
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const doctorRef = db.collection('doctor_profiles').doc(doctorUid);
    const doctor = await doctorRef.get();
    if (!doctor.exists || doctor.data()?.verificationStatus !== 'verified') return NextResponse.json({ error: 'Only verified doctors can receive ABDM demo access.' }, { status: 409 });
    const now = new Date().toISOString();
    const grantRef = db.collection('abdm_demo_grants').doc(grantKey(doctorUid, datasetId));
    if (action === 'grant') {
      await grantRef.set({ doctor_uid: doctorUid, doctorId: doctor.data()?.doctorId, doctorName: doctor.data()?.fullName, dataset_id: datasetId, dataset_name: dataset.name, status: 'active', assigned_by: user.id, assigned_at: now, revoked_at: null }, { merge: true });
    } else {
      const grant = await grantRef.get();
      if (!grant.exists || grant.data()?.status !== 'active') return NextResponse.json({ error: 'This demo database is not currently assigned to that doctor.' }, { status: 409 });
      await grantRef.update({ status: 'revoked', revoked_by: user.id, revoked_at: now });
    }
    await db.collection('access_audit').add({ event: action === 'grant' ? 'abdm_demo_access_granted' : 'abdm_demo_access_revoked', doctor_uid: doctorUid, doctorId: doctor.data()?.doctorId, dataset_id: datasetId, actor_uid: user.id, createdAt: now });
    return NextResponse.json({ updated: true, action, doctorUid, datasetId });
  } catch (error) {
    console.error('ABDM demo access update failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not update ABDM demo access.' }, { status: 500 });
  }
}
