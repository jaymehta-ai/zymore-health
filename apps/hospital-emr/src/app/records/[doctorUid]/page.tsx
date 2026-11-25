'use client';
import { FormEvent, use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ChevronLeft, ChevronRight, Plus, Printer } from 'lucide-react';
import { getFirebaseAuth } from '@/lib/firebase';
import SidebarLayout from '@/components/SidebarLayout';

type Medication = { name: string; dosage: string; frequency: string; timing: string; duration: string };
type HospitalRecord = { id: string; uin: string; patientName: string; phone?: string | null; abhaId?: string | null; abhaStatus: string; doctorUid: string; doctorName: string; hospitalName?: string; recordType: string; simulated?: boolean; date: string; summary: string; clinicalForm?: { complaints?: string[]; clinicalNotes?: string; medications?: Medication[]; followUpAndLabs?: { condition: string; tests: string }[]; vitals?: Record<string, string | number> } | null };
type Patient = { uin: string; patientName: string; phone?: string | null; abhaId?: string | null; abhaStatus: string; assignedDoctorUid: string; assignedDoctorName: string; visitReason: string; createdAt: string; records: HospitalRecord[] };
type DoctorData = { doctor: { id: string; doctorId: string; fullName: string; specialty: string }; patients: Patient[]; visitDays: { date: string; count: number }[] };

const today = new Date();
const emptyVitals = { systolicBp: '', diastolicBp: '', temperatureC: '', oxygenSaturation: '', pulseBpm: '', respiratoryRate: '' };
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export default function DoctorRecordsPage({ params }: { params: Promise<{ doctorUid: string }> }) {
  const { doctorUid } = use(params);
  const searchParams = useSearchParams();
  const [data, setData] = useState<DoctorData | null>(null);
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState('');
  const [activePatient, setActivePatient] = useState<Patient | null>(null);
  const [note, setNote] = useState('');
  const [resourceType, setResourceType] = useState('consultation');
  const [vitals, setVitals] = useState(emptyVitals);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [printRecordId, setPrintRecordId] = useState<string | null>(null);

  useEffect(() => {
    const clearPrintSelection = () => setPrintRecordId(null);
    window.addEventListener('afterprint', clearPrintSelection);
    return () => window.removeEventListener('afterprint', clearPrintSelection);
  }, []);

  async function load() {
    const token = await getFirebaseAuth().currentUser?.getIdToken();
    if (!token) throw new Error('Sign in to the hospital EMR to view these records.');
    const response = await fetch(`/api/emr/records?doctorUid=${encodeURIComponent(doctorUid)}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Could not load the doctor’s records.');
    setData(body);
    return body as DoctorData;
  }

  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : 'Could not load records.')); }, [doctorUid]);

  const recordsForDay = useMemo(() => (data?.patients || []).flatMap(patient => patient.records).filter(record => !selectedDate || record.date.slice(0, 10) === selectedDate).sort((a, b) => b.date.localeCompare(a.date)), [data, selectedDate]);
  const patientsForDay = useMemo(() => {
    const byUin = new Map<string, HospitalRecord>();
    recordsForDay.forEach(record => byUin.set(record.uin, record));
    return [...byUin.values()];
  }, [recordsForDay]);
  const visiblePatients = useMemo<Patient[]>(() => {
    if (!selectedDate) return data?.patients || [];
    return patientsForDay.map(record => {
      const patient = data?.patients.find(item => item.uin === record.uin);
      return { uin: record.uin, patientName: record.patientName, phone: record.phone, abhaId: record.abhaId, abhaStatus: record.abhaStatus, assignedDoctorUid: doctorUid, assignedDoctorName: record.doctorName, visitReason: '', createdAt: record.date, records: [record], ...(patient ? { assignedDoctorName: patient.assignedDoctorName } : {}) };
    });
  }, [data, doctorUid, patientsForDay, selectedDate]);
  const firstDayOffset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const monthLength = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const datesWithVisits = new Map((data?.visitDays || []).map(day => [day.date, day.count] as const));

  async function submitEncounter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activePatient) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const token = await getFirebaseAuth().currentUser?.getIdToken();
      if (!token) throw new Error('Your session expired. Sign in again.');
      const response = await fetch('/api/emr/submit-record', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ uin: activePatient.uin, clinicalForm: { clinicalNotes: note, complaints: [], medications: [], resourceType, vitals: Object.fromEntries(Object.entries(vitals).map(([key, value]) => [key, Number(value)])) }, hospitalName: 'Zymore Partner Hospital' }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not save this encounter.');
      setNotice('Encounter saved in the hospital EMR and assigned to this doctor.');
      setActivePatient(null); setNote(''); setVitals(emptyVitals);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the encounter.'); }
    finally { setBusy(false); }
  }

  const quickPatientUin = searchParams.get('patient');

  return <SidebarLayout><div className="p-8 max-w-6xl">
    <Link href="/records" className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800 no-underline"><ArrowLeft size={15}/>All records</Link>
    {error && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    {notice && <div role="status" className="mt-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</div>}
    {!data ? <div className="py-16 text-center text-sm text-gray-500">Loading doctor records…</div> : <>
      <header className="mb-6 mt-4"><div className="text-[10px] font-bold uppercase tracking-[.14em] text-teal-700">Hospital clinician record</div><h1 className="mt-1 text-2xl font-bold text-gray-900">Dr. {data.doctor.fullName}</h1><p className="mt-1 text-sm text-gray-500">{data.doctor.specialty} · {data.doctor.doctorId}. Hospital records remain in this EMR. Upstream, Gemini receives only the doctor's speech transcript to draft consultation fields.</p></header>
      <div className="grid gap-5 lg:grid-cols-[minmax(300px,390px)_1fr]">
        <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><h2 className="text-sm font-bold text-gray-800">Visit calendar</h2><div className="flex items-center gap-2"><button aria-label="Previous month" className="rounded-lg border border-gray-200 p-1.5" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={16}/></button><button aria-label="Next month" className="rounded-lg border border-gray-200 p-1.5" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={16}/></button></div></div><div className="my-4 text-center text-sm font-semibold text-gray-700">{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</div><div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-gray-400">{['M','T','W','T','F','S','S'].map((day, index) => <div key={`${day}${index}`} className="py-2">{day}</div>)}{Array.from({ length: firstDayOffset }, (_, index) => <div key={`empty${index}`}/>)}{Array.from({ length: monthLength }, (_, index) => { const date = dayKey(new Date(month.getFullYear(), month.getMonth(), index + 1)); const count = datesWithVisits.get(date) || 0; return <button key={date} onClick={() => setSelectedDate(date)} className={`relative rounded-lg py-2 text-xs ${selectedDate === date ? 'bg-teal-700 text-white' : 'text-gray-700 hover:bg-teal-50'}`}>{index + 1}{count > 0 && <span className={`absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${selectedDate === date ? 'bg-white' : 'bg-teal-600'}`}/>}</button>; })}</div><div className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500">{selectedDate ? <><button className="font-semibold text-teal-800" onClick={() => setSelectedDate('')}>Clear date</button><span className="ml-2">Showing {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN')}</span></> : 'Select a date to see that day’s patients.'}</div></section>
        <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center justify-between"><div><h2 className="m-0 text-sm font-bold text-gray-800">{selectedDate ? `Patients treated · ${new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN')}` : 'Patient list'}</h2><p className="mb-0 mt-1 text-xs text-gray-500">Names and hospital IDs are visible to authorized hospital staff.</p></div><span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">{selectedDate ? patientsForDay.length : data.patients.length}</span></div>
          {visiblePatients.length === 0 ? <p className="py-8 text-center text-sm text-gray-500">{selectedDate ? 'No encounter records for this date.' : 'No patients assigned to this doctor yet.'}</p> : <div className="space-y-3">{visiblePatients.map(patient => { const records = patient.records || []; return <article data-focused={patient.uin === quickPatientUin ? 'true' : undefined} className="rounded-xl border border-gray-100 bg-gray-50 p-4 data-[focused=true]:border-teal-400 data-[focused=true]:bg-teal-50" key={`${patient.uin}-${selectedDate || 'all'}`}><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="m-0 text-sm font-bold text-gray-900">{patient.patientName}</h3><p className="mb-0 mt-1 font-mono text-[11px] text-teal-800">Hospital UIN: {patient.uin}{patient.abhaId ? ` · ABHA: ${patient.abhaId}` : ''}</p><p className="mb-0 mt-1 text-xs text-gray-500">{patient.phone ? `Phone: ${patient.phone} · ` : ''}{records.length} encounter record(s)</p></div><div className="flex gap-2"><button onClick={() => setActivePatient(patient)} className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white"><Plus size={13}/>Add encounter</button>{records.length > 0 && <button onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700"><Printer size={13}/>Print list</button>}</div></div>{records.map(record => {
            const medications = record.clinicalForm?.medications || [];
            const vitals = record.clinicalForm?.vitals || {};
            const followUp = record.clinicalForm?.followUpAndLabs || [];
            return <article key={record.id} className="hospital-prescription mt-3 rounded-lg border border-gray-200 bg-white p-4" data-printing={printRecordId === record.id ? 'true' : 'false'}>
              <div className="non-printable flex flex-wrap items-center justify-between gap-2">
                <div><div className="text-xs font-semibold text-gray-700">{record.recordType} · {new Date(record.date).toLocaleString('en-IN')} {record.simulated && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[9px] text-amber-800">SYNTHETIC DEMO</span>}</div>{record.summary && <p className="mb-0 mt-1 whitespace-pre-line text-xs leading-5 text-gray-600">{record.summary}</p>}</div>
                <button type="button" onClick={() => { setPrintRecordId(record.id); window.setTimeout(() => window.print(), 50); }} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700"><Printer size={13}/>Print formal record</button>
              </div>
              <div className="print-only hospital-print-header"><strong>{record.hospitalName || 'Zymore Partner Hospital'}</strong><span>CONSULTATION AND PRESCRIPTION</span></div>
              <div className="print-only hospital-print-patient">
                <div><strong>Patient:</strong> {record.patientName}</div><div><strong>Hospital ID:</strong> {record.uin}</div><div><strong>ABHA ID:</strong> {record.abhaId || 'N/A'}</div>
                <div><strong>Doctor:</strong> Dr. {record.doctorName}</div><div><strong>Specialty:</strong> {data?.doctor.specialty || 'N/A'}</div><div><strong>Date:</strong> {record.date ? new Date(record.date).toLocaleString('en-IN') : 'N/A'}</div>
              </div>
              <section className="hospital-print-section"><h4>Vitals and observations</h4><table className="hospital-prescription-table"><thead><tr><th>Blood pressure</th><th>Temperature</th><th>SpO2</th><th>Pulse</th><th>Respiratory rate</th></tr></thead><tbody><tr><td>{vitals.systolicBp || 'N/A'}/{vitals.diastolicBp || 'N/A'} mmHg</td><td>{vitals.temperatureC || 'N/A'} °C</td><td>{vitals.oxygenSaturation || 'N/A'}%</td><td>{vitals.pulseBpm || 'N/A'} bpm</td><td>{vitals.respiratoryRate || 'N/A'} /min</td></tr></tbody></table></section>
              <section className="hospital-print-section"><h4>Complaints and clinical notes</h4><p><strong>Complaints:</strong> {record.clinicalForm?.complaints?.filter(item => item !== 'N/A').join(', ') || 'N/A'}</p><p className="hospital-prescription-notes">{record.clinicalForm?.clinicalNotes || record.summary || 'N/A'}</p></section>
              <section className="hospital-print-section"><h4>Prescription</h4><table className="hospital-prescription-table"><thead><tr><th>Medicine</th><th>Dose</th><th>Frequency</th><th>Timing</th><th>Duration</th></tr></thead><tbody>{medications.length ? medications.map((item, index) => <tr key={`${record.id}-med-${index}`}><td>{item.name || 'N/A'}</td><td>{item.dosage || 'N/A'}</td><td>{item.frequency || 'N/A'}</td><td>{item.timing || 'N/A'}</td><td>{item.duration || 'N/A'}</td></tr>) : <tr><td colSpan={5}>N/A</td></tr>}</tbody></table></section>
              <section className="hospital-print-section"><h4>Follow-up and investigations</h4><table className="hospital-prescription-table"><thead><tr><th>Condition / follow-up</th><th>Tests</th></tr></thead><tbody>{followUp.length ? followUp.map((item, index) => <tr key={`${record.id}-followup-${index}`}><td>{item.condition || 'N/A'}</td><td>{item.tests || 'N/A'}</td></tr>) : <tr><td>N/A</td><td>N/A</td></tr>}</tbody></table></section>
              <div className="print-only hospital-print-signature"><span>Doctor signature and stamp: __________________________</span><span>Hospital seal: __________________</span></div>
            </article>;
          })}</article>; })}</div>}
        </section>
      </div>
    </>}
    {activePatient && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4"><form onSubmit={submitEncounter} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"><div className="mb-4 flex justify-between"><div><h2 className="m-0 text-lg font-bold">New encounter</h2><p className="mb-0 mt-1 text-xs text-gray-500">{activePatient.patientName} · {activePatient.uin}{activePatient.abhaId ? ` · ${activePatient.abhaId}` : ''}</p></div><button type="button" onClick={() => setActivePatient(null)} className="text-sm text-gray-500">Close</button></div><label className="mb-4 block text-xs font-semibold text-gray-600">Record type<select value={resourceType} onChange={event => setResourceType(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-200 p-2.5 text-sm"><option value="consultation">Consultation</option><option value="prescription">Prescription</option><option value="lab_result">Lab result</option><option value="follow_up">Follow-up</option></select></label><fieldset className="rounded-xl border border-gray-200 p-4"><legend className="px-1 text-xs font-bold text-gray-700">Required observations</legend><div className="grid grid-cols-2 gap-3 md:grid-cols-3">{[['systolicBp','BP systolic (mmHg)',1,300],['diastolicBp','BP diastolic (mmHg)',1,200],['temperatureC','Temperature (°C)',20,50],['oxygenSaturation','SpO₂ (%)',0,100],['pulseBpm','Pulse (bpm)',1,300],['respiratoryRate','Respiratory rate (/min)',1,100]].map(([key,label,min,max]) => <label key={key as string} className="text-[11px] font-medium text-gray-600">{label as string}<input type="number" min={min as number} max={max as number} step={key === 'temperatureC' ? '0.1' : '1'} required value={vitals[key as keyof typeof vitals]} onChange={event => setVitals(current => ({ ...current, [key as string]: event.target.value }))} className="mt-1 w-full rounded-lg border border-gray-200 px-2 py-2 text-sm"/></label>)}</div></fieldset><label className="mt-4 block text-xs font-semibold text-gray-600">Clinical note<textarea required minLength={3} maxLength={3000} value={note} onChange={event => setNote(event.target.value)} className="mt-1 min-h-24 w-full rounded-lg border border-gray-200 p-3 text-sm" placeholder="Document what happened during this visit"/></label>{error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}<button disabled={busy} className="mt-4 w-full rounded-lg bg-teal-700 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Saving encounter…' : 'Save to hospital record'}</button></form></div>}
  </div></SidebarLayout>;
}
