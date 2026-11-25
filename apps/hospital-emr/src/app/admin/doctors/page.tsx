'use client';
import { useEffect, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import SidebarLayout from '@/components/SidebarLayout';

interface DoctorApp { id: string; doctorId?: string; fullName: string; specialty: string; registrationNumber: string; registrationCouncil: string; hprId?: string; createdAt: string; verificationStatus: string; hospitalId?: string; createdByHospital?: boolean; }

export default function AdminDoctorsPage() {
  const [doctors, setDoctors] = useState<DoctorApp[]>([]);
  const [hospitalId, setHospitalId] = useState('zymore-demo-hospital');
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    const token = await getFirebaseAuth().currentUser?.getIdToken();
    const res = await fetch('/api/admin/doctors', { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 403) { setForbidden(true); setLoading(false); return; }
    if (res.ok) { const d = await res.json(); setDoctors(d.doctors || []); if (d.hospitalId) setHospitalId(d.hospitalId); }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function action(doctorId: string, act: 'approve' | 'reject' | 'link') {
    setWorking(doctorId);
    setError('');
    setNotice('');
    try {
      const token = await getFirebaseAuth().currentUser?.getIdToken();
      if (!token) throw new Error('Your session expired. Sign in again.');
      const response = await fetch('/api/admin/doctors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ doctorUid: doctorId, action: act }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not update this application.');
      setNotice(act === 'link' ? 'Verified doctor linked to this hospital.' : body.verificationStatus === 'verified' ? 'Doctor approved successfully.' : 'Doctor application rejected.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update this application.');
    } finally {
      setWorking(null);
    }
  }

  return (
    <SidebarLayout>
      <div className="p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Doctor Applications</h1>
        {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        {notice && <div role="status" className="mb-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</div>}
        {forbidden ? (
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-red-700 text-sm">403 — You don&apos;t have access to this page. Contact your administrator.</div>
        ) : loading ? (
          <div className="flex justify-center py-16"><div className="animate-spin w-8 h-8 rounded-full border-4 border-teal-400 border-t-transparent"/></div>
        ) : doctors.length === 0 ? (
          <div className="text-center py-16 text-gray-400">No pending applications.</div>
        ) : (
          <div className="space-y-4">
            {doctors.map(d => (
              <div key={d.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-semibold text-gray-900">{d.fullName}</div>
                    <div className="text-sm text-gray-500 mt-0.5">{d.specialty} · {d.registrationCouncil} · Reg: {d.registrationNumber}</div>
                    {d.hprId && <div className="text-xs text-gray-400 mt-0.5">HPR: {d.hprId}</div>}
                    {d.verificationStatus === 'verified' && <div className="text-xs text-gray-500 mt-1">{d.createdByHospital && (!d.hospitalId || d.hospitalId === hospitalId) ? 'Linked to this hospital' : d.hospitalId ? 'Linked to another hospital' : 'Not linked to this hospital'}</div>}
                    <div className="text-xs text-gray-400 mt-1">Applied: {new Date(d.createdAt).toLocaleDateString('en-IN')}</div>
                  </div>
                  {d.verificationStatus === 'pending' ? <div className="flex gap-2 ml-4">
                    <button onClick={() => action(d.id, 'approve')} disabled={working === d.id}
                      className="px-4 py-1.5 rounded-lg text-white text-sm font-medium disabled:opacity-60" style={{ background: '#0c897d' }}>
                      {working === d.id ? 'Saving…' : 'Approve'}
                    </button>
                    <button onClick={() => action(d.id, 'reject')} disabled={working === d.id}
                      className="px-4 py-1.5 rounded-lg bg-red-100 text-red-700 text-sm font-medium disabled:opacity-60">
                      Reject
                    </button>
                  </div> : <div className="ml-4 flex items-center gap-2">{d.verificationStatus === 'verified' && !(d.createdByHospital && (!d.hospitalId || d.hospitalId === hospitalId)) && !d.hospitalId && <button onClick={() => action(d.id, 'link')} disabled={working === d.id} className="rounded-lg border border-teal-200 px-3 py-1.5 text-xs font-semibold text-teal-800 disabled:opacity-60">{working === d.id ? 'Linking…' : 'Link to hospital'}</button>}<span className={`rounded-full px-3 py-1 text-xs font-semibold ${d.verificationStatus === 'verified' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>{d.verificationStatus}</span></div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </SidebarLayout>
  );
}
