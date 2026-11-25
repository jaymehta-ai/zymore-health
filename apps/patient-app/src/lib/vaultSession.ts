import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

export async function hasValidVaultSession(userId: string, token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  const db = getFirebaseAdminDb();
  const sessionRef = db.collection('vault_sessions').doc(token);
  const snapshot = await sessionRef.get();
  const expiresAt = Date.parse(String(snapshot.data()?.expiresAt || ''));
  const valid = snapshot.exists && snapshot.data()?.userId === userId && Number.isFinite(expiresAt) && expiresAt > Date.now();
  if (snapshot.exists && !valid) await sessionRef.delete().catch(() => undefined);
  return valid;
}
