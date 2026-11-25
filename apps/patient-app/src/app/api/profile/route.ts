import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';

const supportedLanguages = new Set(['en', 'hi', 'mr', 'bn', 'te', 'ta', 'gu', 'kn', 'ml', 'pa', 'ur', 'or', 'as', 'kok', 'ne', 'mni']);

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  const db = getFirebaseAdminDb();
  const snap = await db.collection('user_profiles').doc(user.id).get();
  if (!snap.exists) return NextResponse.json({});
  const profile = snap.data() || {};
  const { vaultPinHash, emergencyIdHash: _emergencyIdHash, emergencyIdentifier: _emergencyIdentifier, ...safeProfile } = profile;
  return NextResponse.json({ ...safeProfile, hasVaultPin: Boolean(vaultPinHash) }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: 'Invalid profile data.' }, { status: 400 }); }
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : typeof body.fullName === 'string' ? body.fullName.trim() : undefined;
  const dateOfBirth = typeof body.dateOfBirth === 'string' ? body.dateOfBirth : typeof body.dob === 'string' ? body.dob : undefined;
  const state = typeof body.state === 'string' ? body.state.trim() : undefined;
  const rawHasAbha = body.hasAbha;
  const hasAbha = rawHasAbha === true || rawHasAbha === 'yes' ? 'yes' : rawHasAbha === 'unsure' ? 'unsure' : rawHasAbha === false || rawHasAbha === 'no' ? 'no' : undefined;
  const consents = body.consents && typeof body.consents === 'object' ? body.consents as Record<string, unknown> : {};
  if (displayName !== undefined && (displayName.length < 1 || displayName.length > 100)) return NextResponse.json({ error: 'Name must be between 1 and 100 characters.' }, { status: 400 });
  if (dateOfBirth !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(Date.parse(`${dateOfBirth}T00:00:00Z`)) || new Date(`${dateOfBirth}T00:00:00Z`) > new Date())) return NextResponse.json({ error: 'Enter a valid date of birth.' }, { status: 400 });
  if (state !== undefined && state.length > 80) return NextResponse.json({ error: 'Choose a valid state or union territory.' }, { status: 400 });
  if (body.preferredLanguage !== undefined && (typeof body.preferredLanguage !== 'string' || !supportedLanguages.has(body.preferredLanguage))) return NextResponse.json({ error: 'Choose a supported language.' }, { status: 400 });
  if (rawHasAbha !== undefined && !hasAbha) return NextResponse.json({ error: 'Choose an ABHA status.' }, { status: 400 });
  const db = getFirebaseAdminDb();
  const profile: Record<string, unknown> = { userId: user.id, updatedAt: new Date().toISOString() };
  if (displayName !== undefined) profile.displayName = displayName;
  if (dateOfBirth !== undefined) profile.dateOfBirth = dateOfBirth;
  if (state !== undefined) profile.state = state;
  if (typeof body.preferredLanguage === 'string') profile.preferredLanguage = body.preferredLanguage;
  if (typeof body.gender === 'string') profile.gender = body.gender.slice(0, 40);
  for (const key of ['heightCm', 'weightKg'] as const) {
    if (typeof body[key] === 'number' && Number.isFinite(body[key])) profile[key] = body[key];
  }
  if (typeof body.bloodGroup === 'string') profile.bloodGroup = body.bloodGroup.slice(0, 8);
  for (const key of ['medicalHistory', 'dentalHistory', 'currentTreatments', 'allergies'] as const) {
    if (typeof body[key] === 'string') profile[key] = body[key].slice(0, 4000);
  }
  if (Array.isArray(body.medicalConditions)) profile.medicalConditions = body.medicalConditions.slice(0, 30);
  for (const key of ['emergencyContactName', 'emergencyContactPhone'] as const) {
    if (typeof body[key] === 'string') profile[key] = body[key].trim().slice(0, key === 'emergencyContactName' ? 100 : 24);
  }
  if (hasAbha) profile.hasAbha = hasAbha;
  if (typeof body.abhaStatus === 'string' && ['self_reported', 'simulated_demo'].includes(body.abhaStatus)) profile.abhaStatus = body.abhaStatus;
  profile.aiConsent = body.aiConsent === true || consents.aiSummaries === true;
  profile.documentOcrConsent = body.documentOcrConsent === true || consents.ocrEnabled === true;
  profile.voiceTranscriptionConsent = body.voiceTranscriptionConsent === true || consents.voiceTranscription === true;
  profile.marketplaceConsent = body.marketplaceConsent === true || consents.marketplace === true || consents.healthServices === true;
  profile.consents = {
    doctorSharing: consents.doctorSharing === true,
    voiceTranscription: profile.voiceTranscriptionConsent,
    aiSummaries: profile.aiConsent,
    ocrEnabled: profile.documentOcrConsent,
    marketplace: profile.marketplaceConsent,
  };
  if (body.consentAccepted === true || body.consents && (consents as Record<string, unknown>).profileStorage === true || typeof body.healthDataConsentAt === 'string') profile.healthDataConsentAt = new Date().toISOString();
  if (body.onboardingComplete === true || body.isComplete === true) {
    if (!displayName || !dateOfBirth || !body.gender || typeof body.heightCm !== 'number' || typeof body.weightKg !== 'number' || !body.bloodGroup || !(body.consentAccepted === true || consents.profileStorage === true || typeof body.healthDataConsentAt === 'string')) {
      return NextResponse.json({ error: 'Complete required profile fields and confirm profile storage before continuing.' }, { status: 400 });
    }
    profile.isComplete = true;
  }
  for (const key of ['phone', 'kycVerified', 'isMinor', 'guardianKycVerified', 'guardianName', 'guardianRelationship'] as const) {
    if (body[key] !== undefined && (typeof body[key] === 'string' || typeof body[key] === 'boolean')) profile[key] = body[key];
  }
  await db.collection('user_profiles').doc(user.id).set(profile, { merge: true });
  return NextResponse.json({ success: true });
}

export async function PATCH(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: 'Invalid profile update.' }, { status: 400 }); }
  const update: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (body.preferredLanguage !== undefined) {
    if (typeof body.preferredLanguage !== 'string' || !supportedLanguages.has(body.preferredLanguage)) return NextResponse.json({ error: 'Choose a supported language.' }, { status: 400 });
    update.preferredLanguage = body.preferredLanguage;
  }
  if (body.state !== undefined) {
    if (typeof body.state !== 'string' || body.state.trim().length > 80) return NextResponse.json({ error: 'Choose a valid state or union territory.' }, { status: 400 });
    update.state = body.state.trim();
  }
  if (Object.keys(update).length === 1) return NextResponse.json({ error: 'No supported profile fields to update.' }, { status: 400 });
  await getFirebaseAdminDb().collection('user_profiles').doc(user.id).set(update, { merge: true });
  return NextResponse.json({ success: true });
}
