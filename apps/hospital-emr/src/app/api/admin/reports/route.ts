import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital reviewer access is required.' }, { status: 403 });

  const db = getFirebaseAdminDb();
  const snap = await db.collection('access_reports').orderBy('createdAt', 'desc').limit(50).get();
  const reports = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ reports });
}

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital reviewer access is required.' }, { status: 403 });

  const { reportId, action } = await request.json();
  if (!reportId || !['under_review', 'escalated', 'closed'].includes(action)) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const db = getFirebaseAdminDb();
  await db.collection('access_reports').doc(reportId).update({
    status: action,
    updatedBy: user.id,
    updatedAt: new Date().toISOString(),
  });

  return NextResponse.json({ success: true });
}
