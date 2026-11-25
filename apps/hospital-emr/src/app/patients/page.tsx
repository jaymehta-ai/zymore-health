'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getFirebaseAuth } from '@/lib/firebase';
import SidebarLayout from '@/components/SidebarLayout';
import Link from 'next/link';

interface CheckIn {
  id: string;
  uin: string;
  visitReason: string;
  createdAt: string;
  status: string;
  patientName?: string;
  abhaId?: string;
  abhaStatus?: string;
}

export default function PatientsPage() {
  const router = useRouter();
  const [checkins, setCheckins] = useState<CheckIn[]>([]);
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  useEffect(() => {
    getFirebaseAuth().currentUser?.getIdToken().then(async token => {
      const res = await fetch('/api/emr/checkins', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setCheckins(await res.json());
      setLoading(false);
    });
  }, []);

  return (
    <SidebarLayout>
      <div className="p-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Recent Check-Ins</h1>
          <Link href="/patients/checkin"
            className="px-4 py-2 rounded-lg text-white text-sm font-medium" style={{ background: '#0c897d' }}>
            + Check In Patient
          </Link>
        </div>
        {loading ? (
          <div className="flex justify-center py-16"><div className="animate-spin w-8 h-8 rounded-full border-4 border-teal-400 border-t-transparent"/></div>
        ) : checkins.length === 0 ? (
          <div className="text-center py-16 text-gray-400">No check-ins yet.</div>
        ) : (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {['UIN', 'Visit Reason', 'Check-in Time', 'Status', ''].map(h => (
                    <th key={h} className="text-left px-4 py-3 font-medium text-gray-600">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {checkins.map(c => (
                  <>
                    <tr key={c.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono font-semibold text-teal-700">{c.uin}</td>
                      <td className="px-4 py-3 text-gray-700">{c.visitReason}</td>
                      <td className="px-4 py-3 text-gray-500">{new Date(c.createdAt).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${c.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{c.status}</span>
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => setConfirm(c.id)} className="text-xs text-teal-600 underline">View Identity</button>
                      </td>
                    </tr>
                    {confirm === c.id && (
                      <tr key={`${c.id}-detail`} className="bg-amber-50">
                        <td colSpan={5} className="px-4 py-3">
                          {revealed === c.id ? (
                            <div className="text-sm space-y-1">
                              <div><span className="font-medium text-gray-700">Name:</span> {c.patientName || '—'}</div>
                              <div><span className="font-medium text-gray-700">ABHA ID:</span> {c.abhaId || '—'}</div>
                              <div><span className="font-medium text-gray-700">ABHA status:</span> {c.abhaStatus === 'simulated_demo' ? 'Simulated demo only' : c.abhaStatus === 'existing_user_provided' ? 'Patient-provided ID' : 'Not provided'}</div>
                              <button onClick={() => { setRevealed(null); setConfirm(null); }} className="text-xs text-gray-500 underline mt-1">Close</button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-3 text-sm">
                              <span className="text-amber-700">⚠ This will reveal patient identity. Staff access only.</span>
                              <button onClick={() => setRevealed(c.id)} className="px-3 py-1 rounded text-white text-xs" style={{ background: '#0c897d' }}>Confirm & View</button>
                              <button onClick={() => setConfirm(null)} className="text-xs text-gray-500 underline">Cancel</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </SidebarLayout>
  );
}
