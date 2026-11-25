'use client';
import { useEffect, useRef, useState } from 'react';
import type { User } from '@firebase/auth';
import { Mic, Square } from 'lucide-react';

const MAX_MS = 120_000;
const SEGMENT_MS = 50_000;

export default function CloudDoctorDictation({ user, grantId, onTranscript }: { user: User; grantId: string; onTranscript: (text: string) => void }) {
  const [language, setLanguage] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const segmentsRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const activeRef = useRef(false);
  const doneRef = useRef(false);
  const discardRef = useRef(false);
  const segmentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function clearTimers() {
    if (segmentTimerRef.current) clearTimeout(segmentTimerRef.current);
    if (maxTimerRef.current) clearTimeout(maxTimerRef.current);
    if (nextTimerRef.current) clearTimeout(nextTimerRef.current);
    segmentTimerRef.current = null; maxTimerRef.current = null; nextTimerRef.current = null;
  }

  async function finish(stream: MediaStream, selectedLanguage: 'en-IN' | 'hi-IN') {
    if (doneRef.current) return;
    doneRef.current = true; clearTimers();
    stream.getTracks().forEach(track => track.stop());
    streamRef.current = null; recorderRef.current = null; setRecording(false);
    if (discardRef.current) return;
    const segments = segmentsRef.current;
    if (!segments.length) { setError('No audio was recorded. Try again.'); return; }
    const form = new FormData();
    segments.forEach((blob, index) => form.append('audio', blob, `doctor-note-${index + 1}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`));
    form.append('grantId', grantId); form.append('language', selectedLanguage);
    form.append('durationMs', String(Math.min(Date.now() - startedAtRef.current, MAX_MS)));
    setProcessing(true); setError('');
    try {
      const response = await fetch('/api/doctor/transcribe', { method: 'POST', headers: { Authorization: `Bearer ${await user.getIdToken()}` }, body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Speech transcription failed.');
      if (typeof result.transcript !== 'string' || !result.transcript.trim()) throw new Error('No speech was detected.');
      onTranscript(result.transcript.trim());
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Speech transcription failed.'); }
    finally { setProcessing(false); }
  }

  function startSegment(stream: MediaStream, selectedLanguage: 'en-IN' | 'hi-IN') {
    if (!activeRef.current || discardRef.current) return;
    try {
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => { activeRef.current = false; if (recorder.state === 'recording') recorder.stop(); else void finish(stream, selectedLanguage); };
      recorder.onstop = () => {
        if (segmentTimerRef.current) clearTimeout(segmentTimerRef.current);
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size) segmentsRef.current.push(blob);
        if (discardRef.current) return;
        if (activeRef.current && Date.now() - startedAtRef.current < MAX_MS) nextTimerRef.current = setTimeout(() => startSegment(stream, selectedLanguage), 150);
        else { activeRef.current = false; void finish(stream, selectedLanguage); }
      };
      recorder.start(1000);
      segmentTimerRef.current = setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); }, SEGMENT_MS);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not start audio recording.'); activeRef.current = false; void finish(stream, selectedLanguage); }
  }

  async function start() {
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('This browser does not support audio recording.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream; segmentsRef.current = []; startedAtRef.current = Date.now(); activeRef.current = true; doneRef.current = false; discardRef.current = false; setRecording(true);
      startSegment(stream, language);
      maxTimerRef.current = setTimeout(() => { activeRef.current = false; if (nextTimerRef.current) clearTimeout(nextTimerRef.current); if (recorderRef.current?.state === 'recording') recorderRef.current.stop(); else void finish(stream, language); }, MAX_MS);
    } catch (cause) { streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null; setRecording(false); setError(cause instanceof Error && cause.name === 'NotAllowedError' ? 'Microphone permission was denied.' : cause instanceof Error ? cause.message : 'Microphone access was not available.'); }
  }

  function stop() {
    activeRef.current = false;
    if (nextTimerRef.current) clearTimeout(nextTimerRef.current);
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    else if (streamRef.current) void finish(streamRef.current, language);
  }

  useEffect(() => () => {
    discardRef.current = true; activeRef.current = false; clearTimers();
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    streamRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  return <div className="voice-dictation">
    <label className="form-field">Cloud dictation language<select className="input" value={language} onChange={event => setLanguage(event.target.value as 'en-IN' | 'hi-IN')} disabled={recording || processing}><option value="en-IN">English (India)</option><option value="hi-IN">Hindi (India)</option></select></label>
    <button type="button" className="secondary-button" onClick={recording ? stop : () => void start()} disabled={processing}>{recording ? <><Square size={13}/> Stop recording</> : <><Mic size={13}/> Start recording</>}</button>
    <p className="privacy-inline">Google Cloud Speech-to-Text · up to 2 minutes, sent as separate short segments. Audio is not stored by Zymore.</p>
    {processing && <p role="status" className="privacy-inline">Transcribing speech...</p>}
    {error && <p role="alert" className="privacy-inline" style={{ color: '#a33' }}>{error}</p>}
  </div>;
}
