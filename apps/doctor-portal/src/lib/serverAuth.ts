import { NextRequest, NextResponse } from 'next/server';

export async function requireUser(request: NextRequest) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token)
    return {
      user: null,
      response: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }),
    };

  let auth;
  try {
    const { getFirebaseAdminAuth } = await import('./firebaseAdmin');
    auth = getFirebaseAdminAuth();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error';
    console.error('Firebase Admin initialization failed:', message);
    return {
      user: null,
      response: NextResponse.json(
        { error: 'Firebase server authentication is unavailable.' },
        { status: 500 },
      ),
    };
  }

  try {
    const decoded = await auth.verifyIdToken(token);
    return { user: { id: decoded.uid }, response: null };
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || 'unknown')
      : 'unknown';
    const detail = error instanceof Error ? error.message.toLowerCase() : '';
    const reason = detail.includes('incorrect "aud"') || detail.includes('incorrect "iss"') || detail.includes('same firebase project')
      ? 'firebase-project-mismatch'
      : detail.includes('invalid signature') || detail.includes('known public key')
        ? 'signature-or-signing-key-mismatch'
        : detail.includes('decoding firebase id token') || detail.includes('custom token') || detail.includes('no "kid"')
          ? 'not-a-valid-firebase-id-token'
          : 'other-verification-error';
    // Never log the bearer token or decoded claims.
    console.error('Firebase ID token verification failed:', code, reason);
    return {
      user: null,
      response: NextResponse.json(
        { error: 'Session expired. Please sign in again.' },
        { status: 401 },
      ),
    };
  }
}
