import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

type AuditEntry = { id: string; createdAt?: string; timestamp?: string; [key: string]: unknown };

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  const db = getFirebaseAdminDb();
  const [canonical, legacy] = await Promise.all([
    db.collection('access_audit').where('patient_uid', '==', user.id).limit(100).get(),
    db.collection('access_audit').where('userId', '==', user.id).limit(100).get(),
  ]);
  const docs = new Map([...canonical.docs, ...legacy.docs].map(doc => [doc.id, doc] as const));
  const entries: AuditEntry[] = [...docs.values()].map(doc => ({ id: doc.id, ...doc.data() } as AuditEntry))
    .sort((a, b) => String(b.createdAt || b.timestamp || '').localeCompare(String(a.createdAt || a.timestamp || '')))
    .slice(0, 50);
  return NextResponse.json({ entries });
}
