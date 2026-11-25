'use client';
import { useState } from 'react';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getFirebaseAuth } from '@/lib/firebase';
import { onAuthStateChanged } from '@firebase/auth';
import MobileFrame from '@/components/MobileFrame';
import Link from 'next/link';
import { ArrowUpRight, Plus, ShieldCheck, X } from 'lucide-react';
import { appLanguages, indianStates, usePatientLanguage } from '@/lib/patientI18n';

interface Condition { name: string; onsetYear: string; severity: string; medications: string; notes: string; }

const STEPS = ['About you', 'Health background', 'ABHA', 'Consent & privacy'];

function ConsentRow({ checked, label, description, onChange, required = false }: { checked: boolean; label: string; description: string; onChange: (checked: boolean) => void; required?: boolean }) {
  return <label className="flex cursor-pointer items-start gap-3 py-2">
    <input type="checkbox" required={required} checked={checked} onChange={event => onChange(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-teal-700"/>
    <span><strong className="block text-xs font-semibold text-gray-800">{label}</strong><small className="mt-1 block text-[10px] leading-4 text-gray-500">{description}</small></span>
  </label>;
}

export default function OnboardingPage() {
  const router = useRouter();
  const { language, setLanguage, setState: setRegionState } = usePatientLanguage();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [token, setToken] = useState('');

  // Step 1
  const [profile, setProfile] = useState({ fullName: '', dob: '', gender: '', heightCm: '', weightKg: '', bloodGroup: '', emergencyContactName: '', emergencyContactPhone: '', state: '' });

  // Step 2 — dynamic condition tabs
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [activeCondition, setActiveCondition] = useState<number | null>(null);
  const [newCond, setNewCond] = useState('');
  const [allergies, setAllergies] = useState('');
  const [currentTreatments, setCurrentTreatments] = useState('');
  const [dentalHistory, setDentalHistory] = useState('');

  // Step 3
  const [hasAbha, setHasAbha] = useState('unsure');
  // Step 4
  const [consents, setConsents] = useState({ profileStorage: false, aiSummaries: false, ocrEnabled: false, doctorSharing: false, voiceTranscription: false, healthServices: false });

  useEffect(() => onAuthStateChanged(getFirebaseAuth(), async user => {
    if (!user) { router.replace('/login'); return; }
    const editMode = new URLSearchParams(window.location.search).get('edit') === '1';
    const currentToken = await user.getIdToken();
    setToken(currentToken);
    try {
      const response = await fetch('/api/profile', { headers: { Authorization: `Bearer ${currentToken}` }, cache: 'no-store' });
      if (!response.ok) return;
      const saved = await response.json();
      if (saved.isComplete && !editMode) { router.replace('/dashboard'); return; }
      setProfile(previous => ({ ...previous,
        fullName: saved.displayName || saved.fullName || user.displayName || user.email?.split('@')[0] || '',
        dob: saved.dateOfBirth || saved.dob || '',
        gender: saved.gender || '',
        heightCm: saved.heightCm ? String(saved.heightCm) : '',
        weightKg: saved.weightKg ? String(saved.weightKg) : '',
        bloodGroup: saved.bloodGroup || '',
        emergencyContactName: saved.emergencyContactName || '',
        emergencyContactPhone: saved.emergencyContactPhone || '',
        state: saved.state || '',
      }));
      if (typeof saved.state === 'string') setRegionState(saved.state);
      if (typeof saved.preferredLanguage === 'string') setLanguage(saved.preferredLanguage as typeof language);
      setAllergies(saved.allergies || '');
      setCurrentTreatments(saved.currentTreatments || '');
      setDentalHistory(saved.dentalHistory || '');
      setConditions(Array.isArray(saved.medicalConditions) ? saved.medicalConditions : []);
      const savedAbha = saved.hasAbha;
      setHasAbha(savedAbha === true || savedAbha === 'yes' ? 'yes' : savedAbha === 'unsure' ? 'unsure' : 'no');
      const savedConsents = saved.consents || {};
      setConsents({
        profileStorage: Boolean(saved.healthDataConsentAt),
        aiSummaries: saved.aiConsent === true || savedConsents.aiSummaries === true,
        ocrEnabled: saved.documentOcrConsent === true || savedConsents.ocrEnabled === true,
        doctorSharing: savedConsents.doctorSharing === true,
        voiceTranscription: saved.voiceTranscriptionConsent === true || savedConsents.voiceTranscription === true,
        healthServices: saved.marketplaceConsent === true || savedConsents.marketplace === true,
      });
    } catch { setError('Could not load saved registration details. You can still enter them here.'); }
  }), [router]);

  function addCondition() {
    if (!newCond.trim()) return;
    setConditions(prev => [...prev, { name: newCond.trim(), onsetYear: '', severity: '', medications: '', notes: '' }]);
    setActiveCondition(conditions.length);
    setNewCond('');
  }

  function updateCondition(i: number, field: keyof Condition, value: string) {
    setConditions(prev => prev.map((c, idx) => idx === i ? { ...c, [field]: value } : c));
  }

  async function handleFinish() {
    setError('');
    if (!consents.profileStorage) { setError('Please confirm that you want Zymore to save your health profile.'); setStep(3); return; }
    if (!profile.fullName.trim() || !profile.dob || !profile.gender || !profile.heightCm || !profile.weightKg || !profile.bloodGroup) { setError('Complete the required profile fields before saving.'); setStep(0); return; }
    setLoading(true);
    try {
      const currentUser = getFirebaseAuth().currentUser;
      if (!currentUser) throw new Error('Your sign-in session ended. Please sign in again, then continue your profile setup.');
      const freshToken = await currentUser.getIdToken(true);
      setToken(freshToken);
      const response = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${freshToken}` },
        body: JSON.stringify({
          displayName: profile.fullName.trim(), dateOfBirth: profile.dob, gender: profile.gender,
          heightCm: Number(profile.heightCm), weightKg: Number(profile.weightKg), bloodGroup: profile.bloodGroup,
          emergencyContactName: profile.emergencyContactName.trim(), emergencyContactPhone: profile.emergencyContactPhone.trim(),
          state: profile.state, preferredLanguage: language,
          medicalConditions: conditions, medicalHistory: conditions.map(condition => [condition.name, condition.onsetYear && `since ${condition.onsetYear}`, condition.severity && `${condition.severity} severity`, condition.medications && `medicines: ${condition.medications}`, condition.notes].filter(Boolean).join(' — ')).join('\n'),
          allergies, currentTreatments, dentalHistory, hasAbha, abhaStatus: 'self_reported',
          aiConsent: consents.aiSummaries, documentOcrConsent: consents.ocrEnabled,
          voiceTranscriptionConsent: consents.voiceTranscription, marketplaceConsent: consents.healthServices,
          consentAccepted: consents.profileStorage,
          consents: { doctorSharing: consents.doctorSharing, voiceTranscription: consents.voiceTranscription, aiSummaries: consents.aiSummaries, ocrEnabled: consents.ocrEnabled, marketplace: consents.healthServices },
          healthDataConsentAt: new Date().toISOString(), isComplete: true,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save your health profile.');
      router.replace('/dashboard');
    } catch (submitError) { setError(submitError instanceof Error ? submitError.message : 'Could not save your health profile.'); }
    finally { setLoading(false); }
  }

  return (
    <MobileFrame>
      <div className="px-5 pt-6 pb-32">
        <header className="mb-5 flex items-center justify-between"><div className="text-sm font-extrabold tracking-tight text-[#183338]">✚ Zymore</div><span className="flex items-center gap-1 rounded-full border border-gray-200 px-2 py-1 text-[9px] text-gray-500"><ShieldCheck size={12}/> Your health details stay in your account</span></header>
        {/* Progress dots */}
        <div className="flex items-center justify-center gap-2 mb-6">
          {STEPS.map((_, i) => (
            <div key={i} className={`h-2 rounded-full transition-all ${i === step ? 'w-6' : 'w-2'}`}
              style={{ background: i <= step ? '#0c897d' : '#e5e7eb' }}/>
          ))}
        </div>
        <h1 className="text-lg font-bold text-gray-900 mb-1">{STEPS[step]}</h1>
        <p className="text-xs text-gray-500">Share only what you’re comfortable adding. You can update this information later.</p>

        {/* Step 1: Basic Profile */}
        {step === 0 && (
          <div className="space-y-3 mt-4">
            {[
              { label: 'Full Name', key: 'fullName', type: 'text' },
              { label: 'Date of Birth', key: 'dob', type: 'date' },
              { label: 'Height (cm)', key: 'heightCm', type: 'number' },
              { label: 'Weight (kg)', key: 'weightKg', type: 'number' },
            ].map(f => (
              <div key={f.key}>
                <label className="block text-xs font-medium text-gray-600 mb-1">{f.label}</label>
                <input type={f.type} value={(profile as Record<string, string>)[f.key]}
                  onChange={e => setProfile(p => ({ ...p, [f.key]: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"/>
              </div>
            ))}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Choose your state or union territory</label>
              <select value={profile.state} onChange={event => { const value = event.target.value; setProfile(previous => ({ ...previous, state: value })); setRegionState(value); }} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
                <option value="">Select for regional language suggestion (optional)</option>
                {indianStates.map(region => <option key={region} value={region}>{region}</option>)}
              </select>
              <label className="mt-3 block text-xs font-medium text-gray-600 mb-1">Preferred language</label>
              <select value={language} onChange={event => setLanguage(event.target.value as typeof language)} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
                {appLanguages.map(item => <option key={item.code} value={item.code}>{item.native} · {item.name}</option>)}
              </select>
              <p className="mt-1 text-[10px] text-gray-500">You can switch languages any time from the buttons at the top of the app.</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Gender</label>
              <select value={profile.gender} onChange={e => setProfile(p => ({ ...p, gender: e.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
                <option value="">Select</option>
                {['Male','Female','Non-binary','Prefer not to say'].map(g => <option key={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Blood Group</label>
              <select value={profile.bloodGroup} onChange={e => setProfile(p => ({ ...p, bloodGroup: e.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
                <option value="">Select</option>
                {['A+','A-','B+','B-','AB+','AB-','O+','O-','Unknown'].map(g => <option key={g}>{g}</option>)}
              </select>
            </div>
            <div className="mt-4 border-t border-gray-100 pt-4">
              <h2 className="mb-1 text-sm font-bold text-gray-900">Emergency &amp; medical alerts</h2>
              <p className="mb-3 text-[10px] text-gray-500">Helpful for emergency visits. Optional.</p>
              <label className="mb-3 block text-xs font-medium text-gray-600">Known drug allergies &amp; reactions
                <textarea value={allergies} onChange={event => setAllergies(event.target.value)} maxLength={2000} placeholder="e.g., Penicillin (hives), sulfa antibiotics, NSAIDs, or ‘None known’" className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" rows={2}/>
              </label>
              <label className="mb-3 block text-xs font-medium text-gray-600">Emergency contact name
                <input value={profile.emergencyContactName} onChange={event => setProfile(previous => ({ ...previous, emergencyContactName: event.target.value }))} maxLength={100} autoComplete="off" placeholder="e.g., Priya Sharma (Sister)" className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"/>
              </label>
              <label className="block text-xs font-medium text-gray-600">Emergency contact phone
                <input value={profile.emergencyContactPhone} onChange={event => setProfile(previous => ({ ...previous, emergencyContactPhone: event.target.value }))} type="tel" maxLength={24} autoComplete="off" placeholder="e.g., +91 98765 43210" className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"/>
              </label>
            </div>
          </div>
        )}

        {/* Step 2: Medical History */}
        {step === 1 && (
          <div className="mt-4">
            {/* Condition Tabs */}
            <div className="flex flex-wrap gap-2 mb-3">
              {conditions.map((c, i) => (
                <button key={i} onClick={() => setActiveCondition(i)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${activeCondition === i ? 'border-teal-600 text-teal-700 bg-teal-50' : 'border-gray-200 text-gray-600'}`}>
                  {c.name}
                  <span onClick={e => { e.stopPropagation(); setConditions(prev => prev.filter((_, j) => j !== i)); setActiveCondition(null); }}
                    className="text-gray-400 hover:text-red-500"><X size={12}/></span>
                </button>
              ))}
              {/* Add Condition */}
              <div className="flex items-center gap-1">
                <input value={newCond} onChange={e => setNewCond(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') addCondition(); }}
                  placeholder="Add condition…"
                  className="border border-dashed border-gray-300 rounded-full px-3 py-1.5 text-sm w-32 focus:outline-none focus:ring-1 focus:ring-teal-400"/>
                <button onClick={addCondition} className="p-1.5 rounded-full bg-teal-600 text-white"><Plus size={12}/></button>
              </div>
            </div>

            {/* Active condition fields */}
            {activeCondition !== null && conditions[activeCondition] && (
              <div className="bg-gray-50 rounded-2xl p-4 mb-4 space-y-3">
                <h3 className="font-medium text-gray-800 text-sm">{conditions[activeCondition].name}</h3>
                {[
                  { label: 'Onset Year', key: 'onsetYear', type: 'number', placeholder: 'e.g. 2018' },
                  { label: 'Current Medications', key: 'medications', type: 'text', placeholder: 'e.g. Metformin 500mg' },
                  { label: 'Notes', key: 'notes', type: 'text', placeholder: 'Any additional notes' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="block text-xs text-gray-500 mb-1">{f.label}</label>
                    <input type={f.type} placeholder={f.placeholder} value={(conditions[activeCondition] as unknown as Record<string, string>)[f.key]}
                      onChange={e => updateCondition(activeCondition, f.key as keyof Condition, e.target.value)}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" key={f.key}/>
                  </div>
                ))}
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Severity</label>
                  <select value={conditions[activeCondition].severity} onChange={e => updateCondition(activeCondition, 'severity', e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400">
                    <option value="">Select</option>
                    {['Mild','Moderate','Severe'].map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>
            )}

            {/* Other history */}
            {[
              { label: 'Current Treatments', value: currentTreatments, setter: setCurrentTreatments, placeholder: 'e.g. Physiotherapy' },
              { label: 'Dental History', value: dentalHistory, setter: setDentalHistory, placeholder: 'e.g. Braces 2020-2022' },
            ].map(f => (
              <div key={f.label} className="mb-3">
                <label className="block text-xs font-medium text-gray-600 mb-1">{f.label}</label>
                <textarea value={f.value} onChange={e => f.setter(e.target.value)} placeholder={f.placeholder} rows={3}
                  className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"/>
              </div>
            ))}
          </div>
        )}

        {/* Step 3: ABDM */}
        {step === 2 && (
          <div className="mt-4 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Ayushman Bharat Health Account (ABHA)</h2>
              <p className="mb-3 text-xs text-gray-500">ABHA supports consent-based record sharing. This demo does not connect to ABDM yet.</p>
              <div className="space-y-2" role="radiogroup" aria-label="ABHA account status">
                {([['yes','I have an ABHA'],['no','I don’t have one'],['unsure','I’m not sure']] as const).map(([value,label]) => <button key={value} type="button" role="radio" aria-checked={hasAbha === value} onClick={() => setHasAbha(value)} className={`flex min-h-11 w-full touch-manipulation items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${hasAbha === value ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-gray-200 bg-white text-gray-700'}`}><span aria-hidden="true" className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${hasAbha === value ? 'border-teal-700' : 'border-gray-400'}`}>{hasAbha === value && <span className="h-2 w-2 rounded-full bg-teal-700"/>}</span>{label}</button>)}
              </div>
            </div>
            <div className="rounded-2xl border border-[#dcebe7] bg-[#f6fbf9] p-4">
              <a href="https://abha.abdm.gov.in/abha/v3/" target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs font-semibold text-teal-700">Visit the official ABHA portal to create or manage your account <ArrowUpRight size={13}/></a>
              <p className="mb-0 mt-2 text-[10px] leading-4 text-gray-500">We do not collect Aadhaar numbers here. Enter identity details only on an official ABDM flow.</p>
            </div>
          </div>
        )}

        {/* Step 4: Consent */}
        {step === 3 && (
          <div className="mt-4 space-y-4">
            <p className="text-xs text-gray-500 leading-relaxed">Your data belongs to you. Save only the details you choose, and change optional choices any time in Privacy.</p>
            <div className="rounded-2xl border border-[#dcebe7] bg-[#f3faf7] p-3">
              <ConsentRow checked={consents.profileStorage} required label="Save my health profile" description="I consent to storing the details I provide in my Zymore account to show them back to me." onChange={checked => setConsents(previous => ({ ...previous, profileStorage: checked }))}/>
            </div>
            {[
              { key: 'aiSummaries', label: 'Use Gemini for health explanations (optional)', desc: 'If selected, your health history, treatment details, and notes may be sent to Google’s Gemini API to generate plain-language summaries.' },
              { key: 'ocrEnabled', label: 'Let Gemini read uploaded documents (optional)', desc: 'If selected, each PDF or image may be sent to Google’s Gemini API for text extraction. Extracted text is saved for your review and used in a summary only after you confirm it.' },
              { key: 'healthServices', label: 'Show optional health service suggestions (optional)', desc: 'Suggestions appear only when relevant health information is available. Demo requests do not book or order real services.' },
              { key: 'doctorSharing', label: 'Allow sharing with verified doctors (optional)', desc: 'A doctor can view your data only after you grant a specific, time-limited permission.' },
              { key: 'voiceTranscription', label: 'Allow doctor voice transcription (optional)', desc: 'Audio recorded by a doctor you share records with is sent to Google Cloud Speech-to-Text. The resulting doctor speech transcript alone is sent to Gemini to draft consultation fields; your profile and past records are not sent for this step. Zymore does not save the audio, and the doctor must review and submit the draft.' },
            ].map(({ key, label, desc }) => (
              <ConsentRow key={key} checked={consents[key as keyof typeof consents]} label={label} description={desc} onChange={checked => setConsents(previous => ({ ...previous, [key]: checked }))}/>
            ))}
            <p className="text-[10px] leading-4 text-gray-400">You can leave the optional choices unchecked. This is not a medical service or a replacement for your clinician.</p>
          </div>
        )}

        {/* Navigation */}
        {error && <p role="alert" className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
        <div className="fixed bottom-16 left-0 right-0 z-10 flex gap-3 border-t border-gray-100 bg-white px-5 pb-2 pt-3">
          {step > 0 && (
            <button onClick={() => setStep(s => s - 1)} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-medium text-gray-700">Back</button>
          )}
          {step < STEPS.length - 1 ? (
            <button onClick={() => setStep(s => s + 1)} className="flex-1 py-3 rounded-xl text-white text-sm font-semibold" style={{ background: '#0c897d' }}>Next</button>
          ) : (
            <button onClick={handleFinish} disabled={loading} className="flex-1 py-3 rounded-xl text-white text-sm font-semibold disabled:opacity-60" style={{ background: '#0c897d' }}>
              {loading ? 'Saving…' : 'Save and continue'}
            </button>
          )}
        </div>
      </div>
    </MobileFrame>
  );
}

