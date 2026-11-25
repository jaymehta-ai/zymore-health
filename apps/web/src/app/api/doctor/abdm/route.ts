import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getMockAbdmDataset } from '@/lib/mockAbdm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  try {
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const doctor = await db.collection('doctor_profiles').doc(user.id).get();
    if (!doctor.exists || doctor.data()?.verificationStatus !== 'verified') return NextResponse.json({ error: 'A verified doctor profile is required.' }, { status: 403 });
    const grants = await db.collection('abdm_demo_grants').where('doctor_uid', '==', user.id).get();
    const datasets = grants.docs.filter(doc => doc.data().status === 'active').map(doc => {
      const dataset = getMockAbdmDataset(String(doc.data().dataset_id || ''));
      return dataset ? { id: dataset.id, name: dataset.name, facility: dataset.facility, description: dataset.description, patientLabel: dataset.patientLabel, updatedAt: dataset.updatedAt, assignedAt: doc.data().assigned_at } : null;
    }).filter(Boolean);
    const datasetId = request.nextUrl.searchParams.get('datasetId');
    if (!datasetId) return NextResponse.json({ datasets });
    if (!datasets.some(item => item?.id === datasetId)) return NextResponse.json({ error: 'This ABDM demo database has not been assigned to your account.' }, { status: 403 });
    const dataset = getMockAbdmDataset(datasetId)!;
    await db.collection('access_audit').add({ event: 'mock_abdm_dataset_viewed', doctor_uid: user.id, doctorId: doctor.data()?.doctorId, dataset_id: datasetId, actor_uid: user.id, createdAt: new Date().toISOString() });
    return NextResponse.json({ dataset: { id: dataset.id, name: dataset.name, facility: dataset.facility, description: dataset.description, patientLabel: dataset.patientLabel, updatedAt: dataset.updatedAt, bundle: dataset.bundle } });
  } catch (error) {
    console.error('Doctor ABDM demo access failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not load ABDM demo data.' }, { status: 500 });
  }
}
