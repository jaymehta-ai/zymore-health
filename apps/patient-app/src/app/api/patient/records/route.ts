import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { hasValidVaultSession } from '@/lib/vaultSession';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  const db = getFirebaseAdminDb();
  const vaultUnlocked = await hasValidVaultSession(user.id, request.headers.get('x-vault-session') || '');
  const [canonical, legacy] = await Promise.all([
    db.collection('health_records').where('user_id', '==', user.id).limit(100).get(),
    db.collection('health_records').where('userId', '==', user.id).limit(100).get(),
  ]);
  const byId = new Map([...canonical.docs, ...legacy.docs].map(d => [d.id, d]));
  const records = [...byId.values()]
    .filter(d => vaultUnlocked || d.data().privacyTier !== 'locked')
    .map(d => {
      const record = d.data();
      return { id: d.id, ...record, title: record.title || 'Health record', type: record.type || record.resource_type || record.record_type || 'Health record', date: record.date || record.record_date || record.createdAt || record.created_at || '' };
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 100);
  return NextResponse.json({ records, vaultUnlocked });
}

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;

  const formData = await request.formData();
  const title = formData.get('title') as string;
  const type = formData.get('type') as string;
  const date = formData.get('date') as string;
  const privacyTier = (formData.get('privacyTier') as string) || 'general';

  if (!title || !type || !date) return NextResponse.json({ error: 'title, type, and date are required.' }, { status: 400 });
  if (!['general', 'private', 'locked'].includes(privacyTier)) return NextResponse.json({ error: 'Invalid privacyTier.' }, { status: 400 });

  const db = getFirebaseAdminDb();
  const recordRef = db.collection('health_records').doc();
  const record = {
    id: recordRef.id,
    user_id: user.id,
    userId: user.id,
    title,
    type,
    resource_type: type,
    date,
    record_date: date,
    privacyTier,
    aiEnabled: privacyTier !== 'locked',
    source: 'patient',
    fileUrl: null, // Supabase upload skipped — not configured
    createdAt: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };
  await recordRef.set(record);
  return NextResponse.json({ record });
}

export async function DELETE(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  const { recordId } = await request.json();
  const db = getFirebaseAdminDb();
  const snap = await db.collection('health_records').doc(recordId).get();
  if (!snap.exists || (snap.data()?.userId !== user.id && snap.data()?.user_id !== user.id)) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  await db.collection('health_records').doc(recordId).delete();
  return NextResponse.json({ success: true });
}
