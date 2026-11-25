'use client';
import { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { getFirebaseAuth } from '@/lib/firebase';
import { onAuthStateChanged } from '@firebase/auth';
import MicButton from '@/components/MicButton';
import ConsultationForm, { type ClinicalForm } from '@/components/ConsultationForm';
import { CheckCircle } from 'lucide-react';

const emptyForm: ClinicalForm = {
  demographics: { gender: '', age: '', weightKg: '' },
  vitals: { systolicBp: '', diastolicBp: '', temperatureC: '', oxygenSaturation: '', pulseBpm: '', respiratoryRate: '' },
  complaints: [],
  medications: [],
  followUpAndLabs: [],
  clinicalNotes: '',
};

type PatientView = { profile?: { displayName?: string; age?: number | null; bloodGroup?: string }; history?: { medicalHistory?: string; allergies?: string; currentTreatments?: string }; aiSummary?: string; aiSummaryGeneratedAt?: string | null; voiceTranscriptionConsent?: boolean; records?: { id: string; title?: string; summary?: string; clinicalForm?: { medications?: { name: string; dosage: string; frequency: string; timing: string; duration: string }[] } | null; hospitalAmendments?: { medications?: { name: string; dosage: string; frequency: string; timing: string; duration: string }[]; reason?: string; amendedAt?: string }[] }[] };

export default function ConsultationPage({ params }: { params: Promise<{ grantId: string }> }) {
  const { grantId } = use(params);
  const router = useRouter();
  const [token, setToken] = useState('');
  const [uin, setUin] = useState('');
  const [form, setForm] = useState<ClinicalForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [patientView, setPatientView] = useState<PatientView | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(getFirebaseAuth(), async (u) => {
      if (!u) { router.push('/doctor/login'); return; }
      const t = await u.getIdToken();
      setToken(t);
      // Load grant to get UIN
      const res = await fetch('/api/doctor/grants', { headers: { Authorization: `Bearer ${t}` } });
      if (res.ok) {
        const d = await res.json();
        const grant = (d.grants || []).find((g: { id: string; uin?: string }) => g.id === grantId);
        if (grant) {
          setUin(grant.uin || grant.id);
          const patientRes = await fetch(`/api/doctor/patient-data?grantId=${encodeURIComponent(grantId)}`, { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' });
          if (patientRes.ok) { const patientData = await patientRes.json(); setPatientView(patientData.patient || null); }
          else { const body = await patientRes.json(); setError(body.error || 'Patient permission is unavailable.'); }
        }
      }
      setLoading(false);
    });
    return unsub;
  }, [router, grantId]);

  function handleTranscript(transcript: string) {
    setForm(prev => ({ ...prev, clinicalNotes: [prev.clinicalNotes.trim(), transcript].filter(Boolean).join('\n\n') }));
  }

  function handleStructuredDictation(transcript: string, clinicalForm: ClinicalForm) {
    setForm({ ...clinicalForm, clinicalNotes: transcript });
  }

  async function handleSubmit() {
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/doctor/submit-to-emr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ uin, clinicalForm: form, grantId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed');
      setSubmitted(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin w-8 h-8 rounded-full border-4 border-teal-500 border-t-transparent"/></div>;

  return (
    <div className="doctor-portal-page min-h-screen bg-gray-50">
      <header className="doctor-portal-header bg-white border-b border-gray-100 px-8 py-4 flex items-center justify-between">
        <span className="font-bold text-lg text-gray-900"><span className="doctor-brand-mark">✚</span>Consultation Workspace</span>
        <span className="font-mono text-teal-700 text-sm font-semibold bg-teal-50 px-3 py-1 rounded-full">{uin || grantId}</span>
      </header>

      <div className="doctor-portal-content max-w-5xl mx-auto p-8">
        {submitted ? (
          <div className="bg-green-50 border border-green-200 rounded-2xl p-10 text-center">
            <CheckCircle className="mx-auto text-green-500 mb-3" size={40}/>
            <h2 className="font-bold text-green-800 text-xl">Record Submitted</h2>
            <p className="text-green-700 text-sm mt-2">The consultation record has been added to the patient&apos;s Zymore health vault. It will appear in their dashboard and records list.</p>
            <button onClick={() => router.push('/doctor/dashboard')} className="mt-5 px-5 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium">Back to Dashboard</button>
          </div>
        ) : (
          <>
            {patientView && <section className="bg-white rounded-2xl border border-teal-100 shadow-sm p-6 mb-4">
              {patientView.profile && <h2 className="text-lg font-bold text-gray-900">{patientView.profile.displayName || 'Shared patient'}{patientView.profile.age != null ? ` · ${patientView.profile.age} years` : ''}{patientView.profile.bloodGroup ? ` · ${patientView.profile.bloodGroup}` : ''}</h2>}
              {patientView.aiSummary ? <><h3 className="mt-3 text-sm font-semibold text-teal-800">Patient-approved saved Gemini summary</h3><p className="text-sm leading-6 text-gray-700">{patientView.aiSummary}</p><p className="text-xs text-gray-500">AI explanation, not a diagnosis. Confirm against the records and patient history.{patientView.aiSummaryGeneratedAt ? ` Saved ${new Date(patientView.aiSummaryGeneratedAt).toLocaleString('en-IN')}.` : ''}</p></> : <p className="text-sm text-gray-500">No saved AI summary is available or the patient has not opted into AI explanations.</p>}
              {patientView.history && <div className="mt-3 grid gap-2 text-sm text-gray-700"><div><strong>History:</strong> {patientView.history.medicalHistory || 'Not provided'}</div><div><strong>Allergies:</strong> {patientView.history.allergies || 'Not provided'}</div><div><strong>Current treatment:</strong> {patientView.history.currentTreatments || 'Not provided'}</div></div>}
              {patientView.records?.length ? <div className="mt-4 space-y-3"><h3 className="text-sm font-semibold text-gray-800">Shared records</h3>{patientView.records.map(record => { const meds = record.hospitalAmendments?.[record.hospitalAmendments.length - 1]?.medications || record.clinicalForm?.medications || []; return <article key={record.id} className="rounded-xl border border-gray-200 p-3"><strong className="text-sm">{record.title || 'Health record'}</strong><p className="mt-1 text-xs leading-5 text-gray-600">{record.summary}</p>{meds.length > 0 && <div className="text-xs leading-5 text-gray-700"><strong>{record.hospitalAmendments?.length ? 'Latest hospital amendment' : 'Medication plan'}:</strong> {meds.map(m => `${m.name} ${m.dosage}, ${m.frequency}, ${m.timing}, ${m.duration}`).join('; ')}</div>}</article>; })}</div> : null}
            </section>}
            {/* Voice recording */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 flex flex-col gap-4">
              <div><h2 className="mb-1 text-sm font-semibold text-gray-800">Doctor voice dictation</h2><p className="m-0 text-xs text-gray-500">Records for up to 2 minutes, transcribes the doctor's speech, then asks Gemini to draft the form fields. Review and correct every field before submitting.</p></div>
              {patientView?.voiceTranscriptionConsent ? <MicButton grantId={grantId} token={token} onTranscript={handleTranscript} onStructured={handleStructuredDictation}/> : <p className="m-0 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">The patient has not enabled voice-transcription consent. Use the clinical form manually.</p>}
            </div>

            {/* Form */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mt-4">
              <ConsultationForm form={form} onChange={setForm}/>
            </div>

            {error && <p className="text-red-500 text-sm mt-3">{error}</p>}

            <button onClick={handleSubmit} disabled={submitting}
              className="w-full mt-5 py-3 rounded-xl bg-teal-600 text-white font-semibold text-sm hover:bg-teal-700 disabled:opacity-60">
              {submitting ? 'Submitting…' : 'Submit to Hospital Data Manager'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
