import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 90;

const MAX_AUDIO_BYTES = 3 * 1024 * 1024;
const MAX_TOTAL_AUDIO_BYTES = 8 * 1024 * 1024;
const acceptedAudioTypes = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg', 'audio/flac']);

export async function POST(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (response || !user) return response;

  try {
    const form = await request.formData();
    const audioFiles = form.getAll('audio').filter((item): item is File => item instanceof File);
    const grantId = String(form.get('grantId') || '');
    const language = String(form.get('language') || 'en-IN');
    const durationMs = Number(form.get('durationMs'));
    if (audioFiles.length < 1 || audioFiles.length > 3 || !/^[A-Za-z0-9]{20}$/.test(grantId)) {
      return NextResponse.json({ error: 'Select a patient permission and record audio first.' }, { status: 400 });
    }
    const totalAudioBytes = audioFiles.reduce((total, audio) => total + audio.size, 0);
    if (totalAudioBytes > MAX_TOTAL_AUDIO_BYTES || audioFiles.some(audio => !acceptedAudioTypes.has(audio.type.split(';')[0].trim().toLowerCase()) || audio.size < 1 || audio.size > MAX_AUDIO_BYTES)) {
      return NextResponse.json({ error: 'Use up to three supported recording segments, each smaller than 3 MB.' }, { status: 400 });
    }
    if (!['en-IN', 'hi-IN'].includes(language) || !Number.isFinite(durationMs) || durationMs < 500 || durationMs > 120_000) {
      return NextResponse.json({ error: 'Choose English (India) or Hindi (India) and record up to two minutes.' }, { status: 400 });
    }

    const { getFirebaseAdminDb } = await import('@/lib/firebaseAdmin');
    const db = getFirebaseAdminDb();
    const [doctorSnapshot, grantSnapshot] = await Promise.all([
      db.collection('doctor_profiles').doc(user.id).get(),
      db.collection('access_grants').doc(grantId).get(),
    ]);
    const doctor = doctorSnapshot.data();
    const grant = grantSnapshot.data();
    const grantExpiry = Date.parse(String(grant?.expiresAt || ''));
    if (!doctorSnapshot.exists || doctor?.verificationStatus !== 'verified') {
      return NextResponse.json({ error: 'Verified doctor access is required for dictation.' }, { status: 403 });
    }
    if (!grantSnapshot.exists || grant?.doctor_uid !== user.id || grant.status !== 'active' || !Number.isFinite(grantExpiry) || grantExpiry <= Date.now() || !Array.isArray(grant.scopes) || !grant.scopes.includes('add_records')) {
      return NextResponse.json({ error: 'This patient permission does not allow dictation or has expired.' }, { status: 403 });
    }

    const patientRef = db.collection('user_profiles').doc(String(grant.patient_uid));
    const patientSnapshot = await patientRef.get();
    if (patientSnapshot.data()?.voiceTranscriptionConsent !== true) {
      return NextResponse.json({ error: 'The patient has not opted in to doctor voice transcription.' }, { status: 403 });
    }

    const { transcribeDoctorAudio } = await import('@/lib/googleSpeech');
    const transcripts: string[] = [];
    let location = '';
    for (const audio of audioFiles) {
      const result = await transcribeDoctorAudio(Buffer.from(await audio.arrayBuffer()), language as 'en-IN' | 'hi-IN');
      transcripts.push(result.transcript);
      location = result.location;
    }
    const transcript = transcripts.join(' ').trim();

    const latestGrant = await db.collection('access_grants').doc(grantId).get();
    const latest = latestGrant.data();
    const latestExpiry = Date.parse(String(latest?.expiresAt || ''));
    if (!latestGrant.exists || latest?.status !== 'active' || latest?.doctor_uid !== user.id || !Number.isFinite(latestExpiry) || latestExpiry <= Date.now()) {
      return NextResponse.json({ error: 'Patient access expired during transcription. The transcript was discarded.' }, { status: 403 });
    }
    await db.collection('access_audit').add({
      event: 'doctor_voice_transcribed',
      patient_uid: grant.patient_uid,
      doctor_uid: user.id,
      doctorId: doctor.doctorId,
      grant_id: grantId,
      language,
      provider: 'google_cloud_speech_to_text',
      processing_location: location,
      segment_count: audioFiles.length,
      audio_stored: false,
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ transcript, language, audioStored: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'SPEECH_NOT_CONFIGURED') {
      return NextResponse.json({ error: 'Google Cloud Speech-to-Text is not configured on the server.' }, { status: 503 });
    }
    if (message === 'NO_SPEECH_DETECTED') {
      return NextResponse.json({ error: 'No speech was detected. Try again closer to the microphone.' }, { status: 422 });
    }
    console.error('Doctor voice transcription failed:', message || 'unknown provider error');
    return NextResponse.json({ error: 'Speech transcription failed. Check Google Cloud Speech-to-Text setup and try again.' }, { status: 502 });
  }
}
