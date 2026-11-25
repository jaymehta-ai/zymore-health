import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  try {
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const sessionToken = request.headers.get('x-vault-session') || '';
    const session = /^[a-f0-9]{64}$/.test(sessionToken) ? await db.collection('vault_sessions').doc(sessionToken).get() : null;
    const sessionExpiry = Date.parse(String(session?.data()?.expiresAt || ''));
    const vaultUnlocked = Boolean(session?.exists && session?.data()?.userId === user.id && Number.isFinite(sessionExpiry) && sessionExpiry > Date.now());
    const [profile, recordSnapshots, insight] = await Promise.all([
      db.collection('user_profiles').doc(user.id).get(),
      db.collection('health_records').where('user_id', '==', user.id).get(),
      db.collection('ai_insights').doc(user.id).get(),
    ]);
    const records = recordSnapshots.docs.filter(doc => vaultUnlocked || doc.data().privacyTier !== 'locked').map(doc => {
      const { file_path: _filePath, ...record } = doc.data();
      return { id: doc.id, ...record };
    });
    const profileData = profile.data() || {};
    const { vaultPinHash: _vaultPinHash, emergencyIdHash: _emergencyIdHash, ...safeProfile } = profileData;
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: profile.exists ? safeProfile : null,
      healthRecords: records,
      aiInsight: insight.data() || null,
      note: 'Files are not embedded in this JSON export. Download each attached file from the authenticated dashboard before deleting your account.',
    };
    return new NextResponse(JSON.stringify(payload, null, 2), { headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="zymore-health-export.json"',
      'Cache-Control': 'private, no-store',
    } });
  } catch (error) {
    console.error('Patient data export failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not export your health data.' }, { status: 500 });
  }
}
