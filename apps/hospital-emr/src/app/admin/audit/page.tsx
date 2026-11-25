'use client';

import { useCallback, useEffect, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import SidebarLayout from '@/components/SidebarLayout';
import { RefreshCw, ShieldCheck } from 'lucide-react';

interface AuditEntry {
  id: string;
  event?: string;
  actor_uid?: string;
  doctor_uid?: string;
  doctorId?: string;
  patient_uid?: string;
  patient_uin?: string;
  grant_id?: string;
  record_id?: string;
  reason?: string;
  createdAt?: string;
}

function display(value?: string) { return value?.trim() || '—'; }

export default function HospitalAccessLogPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getFirebaseAuth().currentUser?.getIdToken();
      if (!token) throw new Error('Sign in to view the hospital access log.');
      const response = await fetch('/api/admin/audit', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not load the access log.');
      setEntries(Array.isArray(body.entries) ? body.entries : []);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Could not load the hospital access log.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return <SidebarLayout><div className="p-6 md:p-8">
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div><div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.14em] text-teal-700"><ShieldCheck size={14}/> Hospital audit trail</div><h1 className="mb-1 mt-1 text-2xl font-bold text-gray-900">Access Log</h1><p className="m-0 text-sm text-gray-500">Views, record submissions, assignments, and prescription changes recorded for this hospital.</p></div>
      <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 disabled:opacity-50"><RefreshCw size={14} className={loading ? 'animate-spin' : ''}/>Refresh</button>
    </header>
    {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
      {loading && entries.length === 0 ? <div className="p-10 text-center text-sm text-gray-500">Loading hospital access events…</div> : entries.length === 0 ? <div className="p-10 text-center text-sm text-gray-500">No hospital access events have been recorded yet.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-collapse text-left text-xs"><thead className="bg-gray-50 text-[10px] uppercase tracking-wide text-gray-500"><tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Event</th><th className="px-4 py-3">Staff / Doctor</th><th className="px-4 py-3">Patient reference</th><th className="px-4 py-3">Details</th></tr></thead><tbody>{entries.map(entry => <tr key={entry.id} className="border-t border-gray-100 align-top"><td className="whitespace-nowrap px-4 py-3 text-gray-600">{entry.createdAt ? new Date(entry.createdAt).toLocaleString('en-IN') : 'Time unavailable'}</td><td className="px-4 py-3 font-semibold text-gray-800">{display(entry.event).replaceAll('_', ' ')}</td><td className="px-4 py-3 text-gray-600">{display(entry.doctorId || entry.doctor_uid || entry.actor_uid)}</td><td className="px-4 py-3 font-mono text-[10px] text-gray-600">{display(entry.patient_uin || entry.patient_uid)}</td><td className="max-w-sm px-4 py-3 text-gray-600">{entry.reason ? `Reason: ${entry.reason}` : entry.record_id ? `Record: ${entry.record_id}` : entry.grant_id ? `Grant: ${entry.grant_id}` : '—'}</td></tr>)}</tbody></table></div>}
    </section>
    <p className="mt-3 text-[10px] text-gray-400">Showing up to 200 recent events associated with this hospital. Access is restricted to configured hospital reviewers.</p>
  </div></SidebarLayout>;
}
