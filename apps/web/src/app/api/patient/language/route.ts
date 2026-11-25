import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { patientLanguages } from '@/lib/patientLanguages';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  try {
    const { language } = await request.json();
    if (!patientLanguages.some(item => item.code === language)) return NextResponse.json({ error: 'Choose a supported language.' }, { status: 400 });
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const profile = await db.collection('user_profiles').doc(user.id).get();
    if (!profile.data()?.isComplete) return NextResponse.json({ error: 'Complete your profile first.' }, { status: 409 });
    await profile.ref.update({ preferredLanguage: language, updatedAt: new Date().toISOString() });
    return NextResponse.json({ preferredLanguage: language });
  } catch { return NextResponse.json({ error: 'Could not update language preference.' }, { status: 500 }); }
}
