'use client';
import { useCallback, useEffect, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import { onAuthStateChanged } from '@firebase/auth';
import { useRouter } from 'next/navigation';
import { Printer, Plus, Save, X } from 'lucide-react';
import SidebarLayout from '@/components/SidebarLayout';

type Medication = { name: string; dosage: string; frequency: string; timing: string; duration: string };
type RecordItem = { id: string; title: string; summary: string; date: string; source?: string; clinicalForm?: { medications?: Medication[]; vitals?: Record<string, string | number> } | null; vitalSigns?: Record<string, string | number> | null; hospitalAmendments?: { medications: Medication[]; reason: string; amendedAt: string }[] };
type SharedPatient = { grantId: string; expiresAt: string; scopes: string[]; doctorName: string; profile?: { displayName?: string; age?: number | null; bloodGroup?: string }; history?: { medicalHistory?: string; allergies?: string; currentTreatments?: string }; records?: RecordItem[] };

const blankMedication = (): Medication => ({ name: '', dosage: '', frequency: '', timing: '', duration: '' });

export default function SharedPatientsPage() {
  const router = useRouter();
  const [patients, setPatients] = useState<SharedPatient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [printRecordId, setPrintRecordId] = useState<string | null>(null);

  const load = useCallback(async (token?: string) => {
    const activeToken = token || await getFirebaseAuth().currentUser?.getIdToken();
    if (!activeToken) { router.replace('/login'); return; }
    const response = await fetch('/api/emr/shared-patients', { headers: { Authorization: `Bearer ${activeToken}` }, cache: 'no-store' });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Could not load shared patients.');
    setPatients(body.patients || []);
  }, [router]);

  useEffect(() => onAuthStateChanged(getFirebaseAuth(), user => {
    if (!user) { router.replace('/login'); return; }
    void user.getIdToken().then(token => load(token)).catch(e => setError(e instanceof Error ? e.message : 'Could not load shared patients.')).finally(() => setLoading(false));
  }), [load, router]);

  useEffect(() => {
    const clearPrintSelection = () => setPrintRecordId(null);
    window.addEventListener('afterprint', clearPrintSelection);
    return () => window.removeEventListener('afterprint', clearPrintSelection);
  }, []);

  function startEdit(record: RecordItem) {
    const current = record.hospitalAmendments?.[record.hospitalAmendments.length - 1]?.medications || record.clinicalForm?.medications || [];
    setEditing(record.id);
    setMedications(current.length ? current.map(item => ({ ...item })) : [blankMedication()]);
    setReason(''); setError(''); setNotice('');
  }

  async function saveAmendment(grantId: string, recordId: string) {
    setSaving(true); setError(''); setNotice('');
    try {
      const token = await getFirebaseAuth().currentUser?.getIdToken();
      if (!token) throw new Error('Your session expired. Sign in again.');
      const response = await fetch('/api/emr/shared-patients/amendment', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ grantId, recordId, medications, reason }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not save prescription amendment.');
      setNotice('Prescription amendment saved and audited. The doctor’s original plan remains in the record.');
      setEditing(null);
      await load(token);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save prescription amendment.'); }
    finally { setSaving(false); }
  }

  function updateMedication(index: number, field: keyof Medication, value: string) {
    setMedications(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  }

  return <SidebarLayout><div className="p-8 max-w-5xl">
    <div className="mb-6"><div className="text-[10px] font-bold uppercase tracking-[.14em] text-teal-700">Patient-consented access</div><h1 className="text-2xl font-bold text-gray-900 mt-1">Shared patient records</h1><p className="text-sm text-gray-500">Hospital staff can view records only while a patient’s active share to a hospital-linked doctor covers those sections. Views and prescription amendments are audited.</p></div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    {notice && <div role="status" className="mb-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</div>}
    {loading ? <div className="py-16 text-center text-gray-500">Loading patient shares…</div> : patients.length === 0 ? <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">No active patient shares to hospital-linked doctors.</div> : <div className="space-y-4">{patients.map(patient => <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm" key={patient.grantId}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4"><div><h2 className="m-0 text-lg font-bold text-gray-900">{patient.profile?.displayName || 'Patient (profile scope not shared)'}</h2><p className="mb-0 mt-1 text-xs text-gray-500">Shared with {patient.doctorName} · {patient.scopes.join(', ')} · expires {new Date(patient.expiresAt).toLocaleString('en-IN')}</p>{patient.profile && <p className="mb-0 mt-2 text-xs text-gray-600">{patient.profile.age != null ? `${patient.profile.age} years · ` : ''}Blood group: {patient.profile.bloodGroup || 'not recorded'}</p>}</div></div>
      {patient.history && <section className="mt-4 grid gap-2 rounded-xl bg-gray-50 p-4 text-sm text-gray-700"><div><strong>History:</strong> {patient.history.medicalHistory || 'Not shared'}</div><div><strong>Allergies:</strong> {patient.history.allergies || 'Not shared'}</div><div><strong>Current treatment:</strong> {patient.history.currentTreatments || 'Not shared'}</div></section>}
      {patient.scopes.includes('records') && <div className="mt-4 space-y-3">{patient.records?.length ? patient.records.map(record => {
        const amendment = record.hospitalAmendments?.[record.hospitalAmendments.length - 1];
        const currentMeds = amendment?.medications || record.clinicalForm?.medications || [];
        const vitals = record.vitalSigns || record.clinicalForm?.vitals || {};
        return <section className="rounded-xl border border-gray-200 p-4 printable-prescription" data-printing={printRecordId === record.id ? 'true' : 'false'} key={record.id}>
          <p className="print-only">Patient: {patient.profile?.displayName || 'Patient'} · Prescriber: {patient.doctorName}</p>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="m-0 text-sm font-bold text-gray-900">{record.title}</h3><p className="mb-0 mt-1 text-xs text-gray-500">{record.source} · {record.date ? new Date(record.date).toLocaleString('en-IN') : 'Date unavailable'}</p></div><div className="flex gap-2 non-printable"><button onClick={() => { setPrintRecordId(record.id); window.setTimeout(() => window.print(), 0); }} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700"><Printer size={14}/>Print</button>{record.clinicalForm && patient.scopes.includes('manage_prescriptions') && <button onClick={() => startEdit(record)} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white">Edit prescription</button>}</div></div>
          {record.summary && <p className="text-sm leading-5 text-gray-700">{record.summary}</p>}
          {(Object.keys(vitals).length > 0) && <div className="rounded-lg bg-gray-50 p-3 text-xs text-gray-700">Vitals — BP {vitals.systolicBp || '—'}/{vitals.diastolicBp || '—'} mmHg · Temp {vitals.temperatureC || '—'} °C · SpO₂ {vitals.oxygenSaturation || '—'}% · Pulse {vitals.pulseBpm || '—'} bpm · RR {vitals.respiratoryRate || '—'}/min</div>}
          <h4 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-gray-600">Prescription {amendment ? '· hospital amendment' : ''}</h4>
          {currentMeds.length ? <div className="space-y-2">{currentMeds.map((med, index) => <p key={`${record.id}-med-${index}`} className="m-0 text-sm text-gray-800"><strong>{med.name}</strong> — {med.dosage}, {med.frequency}, {med.timing}, {med.duration}</p>)}</div> : <p className="text-sm text-gray-500">No medication plan in this record.</p>}
          {amendment && <p className="mt-3 text-xs text-amber-800">Hospital amendment by staff · {new Date(amendment.amendedAt).toLocaleString('en-IN')} · Reason: {amendment.reason}</p>}
          {editing === record.id && <div className="mt-5 border-t border-gray-100 pt-4 non-printable"><h4 className="mb-3 text-sm font-bold">Amend prescription</h4>{medications.map((med, index) => <div key={index} className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-5">{(['name','dosage','frequency','timing','duration'] as const).map(field => <label key={field} className="text-[10px] font-medium capitalize text-gray-500">{field}<input className="mt-1 w-full rounded border border-gray-200 px-2 py-2 text-xs" value={med[field]} onChange={e => updateMedication(index, field, e.target.value)}/></label>)}<button className="text-xs text-red-600 md:col-span-5 md:text-right" onClick={() => setMedications(items => items.filter((_, i) => i !== index))}><X size={13} className="inline"/> Remove medicine</button></div>)}<button className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-700" onClick={() => setMedications(items => [...items, blankMedication()])}><Plus size={14}/> Add medicine</button><label className="block text-xs font-medium text-gray-600">Reason for amendment<textarea className="mt-1 w-full rounded-lg border border-gray-200 p-2 text-sm" minLength={10} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} required/></label><div className="mt-3 flex gap-2"><button disabled={saving} onClick={() => void saveAmendment(patient.grantId, record.id)} className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"><Save size={13}/>{saving ? 'Saving…' : 'Save audited amendment'}</button><button onClick={() => setEditing(null)} className="rounded-lg border border-gray-200 px-4 py-2 text-xs">Cancel</button></div></div>}
        </section>;
      }) : <p className="text-sm text-gray-500">No records are included in this patient share.</p>}</div>}
    </article>)}</div>}
  </div></SidebarLayout>;
}
