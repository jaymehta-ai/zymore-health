import { v2 } from '@google-cloud/speech';

type SpeechCredentials = { client_email?: string; private_key?: string; project_id?: string };

let speechClient: v2.SpeechClient | null = null;

function getSpeechClient() {
  const projectId = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const location = process.env.GOOGLE_CLOUD_SPEECH_LOCATION?.trim() || 'asia-southeast1';
  if (!projectId) throw new Error('SPEECH_NOT_CONFIGURED');
  if (!/^[a-z0-9-]+$/.test(location)) throw new Error('SPEECH_NOT_CONFIGURED');

  if (!speechClient) {
    let credentials: { client_email: string; private_key: string } | undefined;
    const credentialsBase64 = process.env.GOOGLE_CLOUD_SPEECH_CREDENTIALS_BASE64?.trim();
    if (credentialsBase64) {
      try {
        const parsed = JSON.parse(Buffer.from(credentialsBase64, 'base64').toString('utf8')) as SpeechCredentials;
        if (!parsed.client_email || !parsed.private_key) throw new Error('Invalid credentials.');
        credentials = { client_email: parsed.client_email, private_key: parsed.private_key.replace(/\\n/g, '\n') };
      } catch {
        throw new Error('SPEECH_NOT_CONFIGURED');
      }
    }
    speechClient = new v2.SpeechClient({
      projectId,
      apiEndpoint: `${location}-speech.googleapis.com`,
      ...(credentials ? { credentials } : {}),
    });
  }
  return { client: speechClient, projectId, location };
}

export async function transcribeDoctorAudio(audio: Buffer, language: 'en-IN' | 'hi-IN') {
  const { client, projectId, location } = getSpeechClient();
  const recognizer = `projects/${projectId}/locations/${location}/recognizers/_`;
  const [response] = await client.recognize({
    recognizer,
    config: {
      autoDecodingConfig: {},
      languageCodes: [language],
      model: process.env.GOOGLE_CLOUD_SPEECH_MODEL?.trim() || 'chirp_2',
      features: { enableAutomaticPunctuation: true },
    },
    content: audio,
  });
  const transcript = (response.results || [])
    .flatMap(result => (result.alternatives || []).map(alternative => alternative.transcript || ''))
    .join(' ')
    .trim();
  if (!transcript) throw new Error('NO_SPEECH_DETECTED');
  return { transcript, location };
}
