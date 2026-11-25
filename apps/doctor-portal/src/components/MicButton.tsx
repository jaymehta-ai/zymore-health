'use client';
import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import type { ClinicalForm } from '@/components/ConsultationForm';

interface Props {
  grantId: string;
  token: string;
  onTranscript: (text: string) => void;
  onStructured: (transcript: string, clinicalForm: ClinicalForm) => void;
}

const MAX_RECORDING_MS = 120_000;
const SEGMENT_MS = 50_000;

export default function MicButton({ grantId, token, onTranscript, onStructured }: Props) {
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [language, setLanguage] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [error, setError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const segmentsRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const sessionActiveRef = useRef(false);
  const finalizedRef = useRef(false);
  const discardRef = useRef(false);
  const segmentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maximumTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextSegmentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function clearTimers() {
    if (segmentTimerRef.current) clearTimeout(segmentTimerRef.current);
    if (maximumTimerRef.current) clearTimeout(maximumTimerRef.current);
    if (nextSegmentTimerRef.current) clearTimeout(nextSegmentTimerRef.current);
    segmentTimerRef.current = null;
    maximumTimerRef.current = null;
    nextSegmentTimerRef.current = null;
  }

  async function finishSession(stream: MediaStream, selectedLanguage: 'en-IN' | 'hi-IN') {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    clearTimers();
    stream.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setRecording(false);
    if (discardRef.current) return;

    const segments = segmentsRef.current;
    const durationMs = Math.min(Date.now() - startedAtRef.current, MAX_RECORDING_MS);
    if (!segments.length) { setError('No audio was recorded. Please try again.'); return; }

    const form = new FormData();
    segments.forEach((blob, index) => {
      const extension = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('ogg') ? 'ogg' : 'webm';
      form.append('audio', blob, `doctor-dictation-${index + 1}.${extension}`);
    });
    form.append('grantId', grantId);
    form.append('language', selectedLanguage);
    form.append('durationMs', String(durationMs));
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/emr/transcribe', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Speech transcription failed.');
      if (typeof data.transcript !== 'string' || !data.transcript.trim()) throw new Error('No speech was detected.');
      const transcript = data.transcript.trim();
      onTranscript(transcript);

      const structureResponse = await fetch('/api/emr/structure-consultation', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ grantId, transcript }),
      });
      const structured = await structureResponse.json();
      if (!structureResponse.ok) throw new Error(structured.error || 'Transcript captured, but Gemini could not draft the consultation fields.');
      onStructured(transcript, structured.clinicalForm as ClinicalForm);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Dictation could not be processed.');
    } finally {
      setLoading(false);
    }
  }

  function startSegment(stream: MediaStream, selectedLanguage: 'en-IN' | 'hi-IN') {
    if (!sessionActiveRef.current || discardRef.current) return;
    try {
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        setError('Audio recording failed. Check microphone permission and try again.');
        sessionActiveRef.current = false;
        if (recorder.state === 'recording') recorder.stop();
        else void finishSession(stream, selectedLanguage);
      };
      recorder.onstop = () => {
        if (segmentTimerRef.current) clearTimeout(segmentTimerRef.current);
        const segment = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (segment.size) segmentsRef.current.push(segment);
        if (discardRef.current) return;
        if (sessionActiveRef.current && Date.now() - startedAtRef.current < MAX_RECORDING_MS) {
          nextSegmentTimerRef.current = setTimeout(() => startSegment(stream, selectedLanguage), 150);
        } else {
          sessionActiveRef.current = false;
          void finishSession(stream, selectedLanguage);
        }
      };
      recorder.start(1000);
      segmentTimerRef.current = setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); }, SEGMENT_MS);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start an audio segment.');
      sessionActiveRef.current = false;
      void finishSession(stream, selectedLanguage);
    }
  }

  async function startRecording() {
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('This browser does not support audio recording.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      segmentsRef.current = [];
      startedAtRef.current = Date.now();
      sessionActiveRef.current = true;
      finalizedRef.current = false;
      discardRef.current = false;
      setRecording(true);
      startSegment(stream, language);
      maximumTimerRef.current = setTimeout(() => {
        sessionActiveRef.current = false;
        if (nextSegmentTimerRef.current) clearTimeout(nextSegmentTimerRef.current);
        if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
        else void finishSession(stream, language);
      }, MAX_RECORDING_MS);
    } catch (cause) {
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      setRecording(false);
      setError(cause instanceof Error && cause.name === 'NotAllowedError' ? 'Microphone permission was denied.' : cause instanceof Error ? cause.message : 'Microphone access was not available.');
    }
  }

  function stopRecording() {
    sessionActiveRef.current = false;
    if (nextSegmentTimerRef.current) clearTimeout(nextSegmentTimerRef.current);
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    else if (streamRef.current) void finishSession(streamRef.current, language);
  }

  useEffect(() => () => {
    discardRef.current = true;
    sessionActiveRef.current = false;
    clearTimers();
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    streamRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  return <div className="flex flex-col items-center gap-3">
    <label className="text-xs text-gray-500">Dictation language
      <select value={language} onChange={event => setLanguage(event.target.value as 'en-IN' | 'hi-IN')} disabled={recording || loading} className="ml-2 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700">
        <option value="en-IN">English (India)</option><option value="hi-IN">Hindi (India)</option>
      </select>
    </label>
    <button type="button" onClick={recording ? stopRecording : () => void startRecording()} disabled={loading}
      className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition-all disabled:opacity-60 ${recording ? 'bg-red-500 animate-pulse' : 'bg-teal-700 hover:bg-teal-800'}`}
      title={recording ? 'Stop recording' : 'Start voice recording'}>
      {recording ? <Square className="text-white" size={24}/> : <Mic className="text-white" size={24}/>}
    </button>
    <span className="text-xs text-gray-500">{loading ? 'Transcribing and drafting form fields...' : recording ? 'Recording in 50-second segments · 2 minutes max' : 'Record doctor dictation · transcript and fields require your review'}</span>
    <span className="max-w-xs text-center text-[10px] leading-4 text-gray-400">Audio is sent to Google Cloud Speech-to-Text. Gemini receives only the resulting doctor speech transcript, not patient profile or health-record data. Zymore does not save the audio or transcript automatically.</span>
    {error && <p className="text-xs text-red-500" role="alert">{error}</p>}
  </div>;
}
