import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export const dynamic = 'force-dynamic';

type AuditEntry = { id: string; hospital_id?: string; doctor_uid?: string; actor_uid?: string; createdAt?: string; [key: string]: unknown };

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital staff access is required.' }, { status: 403 });

  try {
    const db = getFirebaseAdminDb();
    const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
    const doctorSnapshot = await db.collection('doctor_profiles').where('createdByHospital', '==', true).get();
    const hospitalDoctorUids = new Set(doctorSnapshot.docs
      .filter(doc => !doc.data().hospitalId || doc.data().hospitalId === hospitalId)
      .map(doc => doc.id));
    const hospitalStaff = (process.env.DOCTOR_REVIEWER_UIDS || '').split(',').map(value => value.trim()).filter(Boolean);
    const auditQueries = [db.collection('access_audit').where('hospital_id', '==', hospitalId).limit(300).get()];
    for (const doctorUid of hospitalDoctorUids) auditQueries.push(db.collection('access_audit').where('doctor_uid', '==', doctorUid).limit(150).get());
    for (const staffUid of hospitalStaff) auditQueries.push(db.collection('access_audit').where('actor_uid', '==', staffUid).limit(150).get());
    const auditSnapshots = await Promise.all(auditQueries);
    const auditDocs = new Map(auditSnapshots.flatMap(snapshot => snapshot.docs).map(doc => [doc.id, doc] as const));
    const entries: AuditEntry[] = [...auditDocs.values()].map(doc => ({ id: doc.id, ...doc.data() } as AuditEntry))
      .filter(entry => entry.hospital_id === hospitalId || hospitalDoctorUids.has(String(entry.doctor_uid || '')) || (hospitalStaff.includes(String(entry.actor_uid || '')) && entry.hospital_id === undefined))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 200);
    return NextResponse.json({ hospitalId, entries }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Hospital access log read failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not load the hospital access log.' }, { status: 500 });
  }
}
