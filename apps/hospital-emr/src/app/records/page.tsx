'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Users, CalendarDays, FileText } from 'lucide-react';
import { getFirebaseAuth } from '@/lib/firebase';
import SidebarLayout from '@/components/SidebarLayout';

type Doctor = { id: string; doctorId: string; fullName: string; specialty: string };
type Patient = { uin: string; patientName: string; abhaId?: string | null; assignedDoctorUid: string; assignedDoctorName: string; records: { id: string; date: string }[] };

export default function RecordsPage() {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [assignment, setAssignment] = useState<Record<string, string>>({});
  const [assigning, setAssigning] = useState<string | null>(null);

  const loadRecords = useCallback(async (token?: string) => {
    const currentToken = token || await getFirebaseAuth().currentUser?.getIdToken();
    if (!currentToken) throw new Error('Sign in to the hospital EMR to view records.');
    const response = await fetch('/api/emr/records', { headers: { Authorization: `Bearer ${currentToken}` }, cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not load hospital records.');
    setDoctors(data.doctors || []); setPatients(data.patients || []);
  }, []);

  useEffect(() => {
    void loadRecords().catch(error => setError(error instanceof Error ? error.message : 'Could not load hospital records.')).finally(() => setLoading(false));
  }, [loadRecords]);

  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    return patients.filter(patient => [patient.patientName, patient.uin, patient.abhaId || '', patient.assignedDoctorName].some(value => value.toLowerCase().includes(query)));
  }, [patients, search]);

  async function assignPatient(uin: string) {
    const doctorUid = assignment[uin];
    if (!doctorUid) return;
    setAssigning(uin); setError(''); setNotice('');
    try {
      const token = await getFirebaseAuth().currentUser?.getIdToken();
      if (!token) throw new Error('Your session expired. Sign in again.');
      const response = await fetch(`/api/emr/checkins/${encodeURIComponent(uin)}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ doctorUid }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not assign this patient.');
      setNotice(`${uin} assigned to ${body.assignedDoctorName}.`);
      setAssignment(current => { const next = { ...current }; delete next[uin]; return next; });
      await loadRecords(token);
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not assign this patient.'); }
    finally { setAssigning(null); }
  }

  return <SidebarLayout><div className="p-8">
    <header className="mb-7"><div className="text-[10px] font-bold uppercase tracking-[.14em] text-teal-700">Hospital EMR · private to this facility</div><h1 className="mt-1 text-2xl font-bold text-gray-900">Patient records</h1><p className="mt-2 text-sm text-gray-500">Hospital-entered identity and encounter records stay in the hospital EMR. They are not sent to Gemini.</p></header>
    <div className="mb-7 max-w-2xl"><label className="relative block"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={17}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search patient name, UIN, ABHA ID, or assigned doctor" className="w-full rounded-xl border border-gray-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-teal-500"/></label></div>
    {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    {notice && <div role="status" className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</div>}
    {search.trim() && <section className="mb-8"><h2 className="mb-3 text-sm font-bold text-gray-800">Patient matches ({matches.length})</h2>{matches.length ? <div className="grid gap-3 md:grid-cols-2">{matches.map(patient => <Link key={patient.uin} href={patient.assignedDoctorUid ? `/records/${encodeURIComponent(patient.assignedDoctorUid)}?patient=${encodeURIComponent(patient.uin)}` : '/patients'} className="rounded-xl border border-gray-200 bg-white p-4 text-inherit no-underline hover:border-teal-300"><div className="font-semibold text-gray-900">{patient.patientName}</div><div className="mt-1 font-mono text-xs text-teal-800">UIN {patient.uin}</div><div className="mt-1 text-xs text-gray-500">{patient.abhaId ? `ABHA ${patient.abhaId} · ` : ''}{patient.assignedDoctorUid ? `Dr. ${patient.assignedDoctorName}` : 'Unassigned'} · {patient.records.length} encounter record(s)</div></Link>)}</div> : <p className="text-sm text-gray-500">No patient matched that name or identifier.</p>}</section>}
    {patients.some(patient => !patient.assignedDoctorUid) && <section className="mb-8"><h2 className="mb-3 text-sm font-bold text-gray-800">Check-ins needing a doctor assignment</h2><div className="grid gap-3 md:grid-cols-2">{patients.filter(patient => !patient.assignedDoctorUid).map(patient => <article key={patient.uin} className="rounded-xl border border-amber-200 bg-amber-50 p-4"><div className="font-semibold text-gray-900">{patient.patientName}</div><div className="mt-1 font-mono text-xs text-teal-800">UIN {patient.uin}{patient.abhaId ? ` · ABHA ${patient.abhaId}` : ''}</div><div className="mt-3 flex gap-2"><select aria-label={`Assign ${patient.patientName} to a doctor`} value={assignment[patient.uin] || ''} onChange={event => setAssignment(current => ({ ...current, [patient.uin]: event.target.value }))} className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs"><option value="">Choose doctor</option>{doctors.map(doctor => <option key={doctor.id} value={doctor.id}>{doctor.fullName}</option>)}</select><button disabled={!assignment[patient.uin] || assigning === patient.uin} onClick={() => void assignPatient(patient.uin)} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{assigning === patient.uin ? 'Saving…' : 'Assign'}</button></div></article>)}</div></section>}
    <section><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold text-gray-800">Doctors</h2>{loading && <span className="text-xs text-gray-400">Loading…</span>}</div>{!loading && doctors.length === 0 ? <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">No verified doctors are linked to this hospital yet.</div> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{doctors.map(doctor => {
      const patientCount = patients.filter(patient => patient.assignedDoctorUid === doctor.id).length;
      const encounterCount = patients.filter(patient => patient.assignedDoctorUid === doctor.id).reduce((total, patient) => total + patient.records.length, 0);
      return <Link href={`/records/${encodeURIComponent(doctor.id)}`} key={doctor.id} className="rounded-2xl border border-gray-200 bg-white p-5 text-inherit no-underline shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"><div className="flex items-start justify-between"><div><div className="text-lg font-bold text-gray-900">Dr. {doctor.fullName}</div><p className="mb-0 mt-1 text-xs text-gray-500">{doctor.specialty || 'Hospital doctor'} · {doctor.doctorId}</p></div><Users className="text-teal-700" size={20}/></div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-lg bg-gray-50 p-3"><div className="text-lg font-bold text-gray-800">{patientCount}</div><div className="text-[10px] text-gray-500">assigned patients</div></div><div className="rounded-lg bg-gray-50 p-3"><div className="text-lg font-bold text-gray-800">{encounterCount}</div><div className="text-[10px] text-gray-500">encounter records</div></div></div><div className="mt-4 flex gap-4 text-[11px] font-semibold text-teal-800"><span><CalendarDays size={13} className="mr-1 inline"/>Open calendar</span><span><FileText size={13} className="mr-1 inline"/>Patient list</span></div></Link>;
    })}</div>}</section>
  </div></SidebarLayout>;
}
