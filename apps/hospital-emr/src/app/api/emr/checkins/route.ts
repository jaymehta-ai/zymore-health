import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital staff access is required.' }, { status: 403 });

  const db = getFirebaseAdminDb();
  const snap = await db.collection('hospital_uin_map')
    .orderBy('createdAt', 'desc')
    .limit(50)
    .get();

  const checkins = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return NextResponse.json(checkins);
}
