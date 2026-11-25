import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { patientLanguages } from '@/lib/patientLanguages';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bloodGroups = new Set(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown']);

function cleanText(value: unknown, maxLength: number) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function validDateOfBirth(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  const now = new Date();
  const oldest = new Date('1900-01-01T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && date <= now && date >= oldest;
}

function parseMeasurement(value: unknown, min: number, max: number) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : NaN;
}

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  try {
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const snapshot = await getFirebaseAdminDb().collection('user_profiles').doc(user.id).get();
    const stored = snapshot.exists ? snapshot.data() : null;
    if (!stored) return NextResponse.json({ profile: null }, { headers: { 'Cache-Control': 'private, no-store' } });
    const { emergencyIdHash, emergencyIdentifier: _emergencyIdentifier, vaultPinHash, ...safeProfile } = stored;
    return NextResponse.json({ profile: { ...safeProfile, emergencyIdLinked: typeof emergencyIdHash === 'string', hasVaultPin: Boolean(vaultPinHash) } }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Profile read failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not load your profile.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;
  try {
    const body = await request.json();
    const displayName = cleanText(body.displayName, 100);
    const dateOfBirth = body.dateOfBirth;
    const gender = ['female', 'male', 'non_binary', 'self_described'].includes(body.gender) ? body.gender : '';
    const heightCm = parseMeasurement(body.heightCm, 30, 250);
    const weightKg = parseMeasurement(body.weightKg, 2, 350);
    const bloodGroup = body.bloodGroup;
    const hasAbha = ['yes', 'no', 'unsure'].includes(body.hasAbha) ? body.hasAbha : null;
    const consentAccepted = body.consentAccepted === true;
    const aiConsent = body.aiConsent === true;
    const documentOcrConsent = body.documentOcrConsent === true;
    const voiceTranscriptionConsent = body.voiceTranscriptionConsent === true;
    const marketplaceConsent = body.marketplaceConsent === true;
    const preferredLanguage = patientLanguages.some(language => language.code === body.preferredLanguage) ? body.preferredLanguage : 'en';
    const emergencyAccessOptIn = body.emergencyAccessOptIn === true;

    if (!displayName || !validDateOfBirth(dateOfBirth) || Number.isNaN(heightCm) || heightCm === null || Number.isNaN(weightKg) || weightKg === null || !bloodGroups.has(bloodGroup) || !hasAbha || !consentAccepted) {
      return NextResponse.json({ error: 'Please complete the required profile fields and accept the health data notice.' }, { status: 400 });
    }

    const now = new Date().toISOString();
    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const doctorAccount = await db.collection('doctor_profiles').doc(user.id).get();
    if (doctorAccount.exists) return NextResponse.json({ error: 'This account is set up as a doctor. Use a separate account for a patient profile.' }, { status: 409 });
    const ref = db.collection('user_profiles').doc(user.id);
    const previous = await ref.get();
    let emergencyIdHash: string | null = null;
    if (emergencyAccessOptIn) {
      const entered = cleanText(body.emergencyIdentifier, 40).replace(/\D/g, '');
      if (entered) {
        if (entered.length !== 12) return NextResponse.json({ error: 'Enter a valid 12-digit identifier for the simulated emergency link.' }, { status: 400 });
        const salt = process.env.EMERGENCY_ID_SALT;
        if (!salt) return NextResponse.json({ error: 'Emergency lookup is not configured on this demo server.' }, { status: 503 });
        emergencyIdHash = createHash('sha256').update(`${salt}:${entered}`).digest('hex');
      } else if (typeof previous.data()?.emergencyIdHash === 'string') emergencyIdHash = previous.data()?.emergencyIdHash;
      else return NextResponse.json({ error: 'Enter the identifier to link emergency access.' }, { status: 400 });
    }
    const profile = {
      user_id: user.id,
      displayName,
      dateOfBirth,
      gender,
      preferredLanguage,
      emergencyAccessOptIn,
      emergencyIdHash,
      heightCm,
      weightKg,
      bloodGroup,
      allergies: cleanText(body.allergies, 1500),
      emergencyContact: cleanText(body.emergencyContact, 200),
      medicalHistory: cleanText(body.medicalHistory, 4000),
      dentalHistory: cleanText(body.dentalHistory, 2000),
      currentTreatments: cleanText(body.currentTreatments, 3000),
      allergies: cleanText(body.allergies, 2000),
      emergencyContactName: cleanText(body.emergencyContactName, 100),
      emergencyContactPhone: cleanText(body.emergencyContactPhone, 24),
      hasAbha,
      isComplete: true,
      healthDataConsentAt: previous.data()?.healthDataConsentAt || now,
      aiConsent,
      aiConsentAt: aiConsent ? now : null,
      documentOcrConsent,
      documentOcrConsentAt: documentOcrConsent ? now : null,
      voiceTranscriptionConsent,
      voiceTranscriptionConsentAt: voiceTranscriptionConsent ? (previous.data()?.voiceTranscriptionConsentAt || now) : null,
      marketplaceConsent,
      marketplaceConsentAt: marketplaceConsent ? now : null,
      updatedAt: now,
      createdAt: previous.data()?.createdAt || now,
    };
    await ref.set(profile, { merge: true });
    if (!aiConsent) await db.collection('ai_insights').doc(user.id).delete();
    const { emergencyIdHash: _emergencyIdHash, ...safeProfile } = profile;
    return NextResponse.json({ profile: { ...safeProfile, emergencyIdLinked: typeof emergencyIdHash === 'string' } }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Profile save failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not save your profile. Please try again.' }, { status: 500 });
  }
}
