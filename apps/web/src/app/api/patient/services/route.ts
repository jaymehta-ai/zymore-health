import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const catalog: Record<string, { title: string; vendor: string; kind: 'lab' | 'medicine' }> = {
  'home-lab': { title: 'Home blood collection', vendor: 'Demo Diagnostics', kind: 'lab' },
  'medicine-delivery': { title: 'Prescription medicine delivery', vendor: 'Demo Pharmacy', kind: 'medicine' },
};

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  try {
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const rows = await getFirebaseAdminDb().collection('demo_service_requests').where('patient_uid', '==', user.id).get();
    return NextResponse.json({ requests: rows.docs.map(doc => ({ id: doc.id, ...doc.data() })) });
  } catch { return NextResponse.json({ error: 'Could not load demo service requests.' }, { status: 500 }); }
}

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  try {
    const { itemId, city, pincode, cityTier, context } = await request.json();
    const item = catalog[String(itemId || '')];
    if (!item) return NextResponse.json({ error: 'Choose an available demo service.' }, { status: 400 });
    const cleanCity = typeof city === 'string' ? city.trim().slice(0, 100) : '';
    const cleanPincode = typeof pincode === 'string' ? pincode.trim() : '';
    if (!cleanCity || !/^\d{6}$/.test(cleanPincode) || !['1', '2', '3', '4'].includes(String(cityTier))) return NextResponse.json({ error: 'Enter city/town, a six-digit pincode, and city tier 1–4.' }, { status: 400 });
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const profile = await db.collection('user_profiles').doc(user.id).get();
    if (!profile.data()?.isComplete) return NextResponse.json({ error: 'Complete your patient profile first.' }, { status: 409 });
    const now = new Date().toISOString();
    const ref = db.collection('demo_service_requests').doc();
    await ref.set({ ...item, patient_uid: user.id, status: 'demo_requested', orderStatus: 'request_received', delivery: { city: cleanCity, pincode: cleanPincode, cityTier: Number(cityTier) }, context: typeof context === 'string' ? context.slice(0, 300) : '', is_demo: true, createdAt: now, updatedAt: now });
    await db.collection('access_audit').add({ event: `patient_demo_${item.kind}_requested`, patient_uid: user.id, request_id: ref.id, actor_uid: user.id, createdAt: now });
    return NextResponse.json({ request: { id: ref.id, ...item, status: 'demo_requested', is_demo: true, createdAt: now }, notice: 'Demo request saved. No real order or booking was placed.' }, { status: 201 });
  } catch { return NextResponse.json({ error: 'Could not save the demo request.' }, { status: 500 }); }
}
