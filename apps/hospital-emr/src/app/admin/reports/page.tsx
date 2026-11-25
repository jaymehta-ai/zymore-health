'use client';
import { useEffect, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import SidebarLayout from '@/components/SidebarLayout';

interface Report { id: string; userId: string; type: string; description: string; status: string; createdAt: string; }

export default function AdminReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState<string | null>(null);

  async function load() {
    const token = await getFirebaseAuth().currentUser?.getIdToken();
    const res = await fetch('/api/admin/reports', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) { const d = await res.json(); setReports(d.reports || []); }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function update(reportId: string, action: string) {
    setWorking(reportId);
    const token = await getFirebaseAuth().currentUser?.getIdToken();
    await fetch('/api/admin/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ reportId, action }),
    });
    await load();
    setWorking(null);
  }

  const statusColor: Record<string, string> = { open: 'bg-red-100 text-red-700', under_review: 'bg-yellow-100 text-yellow-700', escalated: 'bg-orange-100 text-orange-700', closed: 'bg-gray-100 text-gray-500' };

  return (
    <SidebarLayout>
      <div className="p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Access Concern Reports</h1>
        {loading ? (
          <div className="flex justify-center py-16"><div className="animate-spin w-8 h-8 rounded-full border-4 border-teal-400 border-t-transparent"/></div>
        ) : reports.length === 0 ? (
          <div className="text-center py-16 text-gray-400">No reports.</div>
        ) : (
          <div className="space-y-4">
            {reports.map(r => (
              <div key={r.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[r.status] || 'bg-gray-100 text-gray-500'}`}>{r.status.replace('_', ' ')}</span>
                      <span className="text-xs text-gray-400">{r.type}</span>
                      <span className="text-xs text-gray-400">{new Date(r.createdAt).toLocaleDateString('en-IN')}</span>
                    </div>
                    <p className="text-sm text-gray-700">{r.description}</p>
                    <p className="text-xs text-gray-400 mt-1">User: {r.userId}</p>
                  </div>
                  <div className="flex gap-2 ml-4 flex-col">
                    <button onClick={() => update(r.id, 'under_review')} disabled={working === r.id} className="px-3 py-1 rounded text-xs bg-yellow-100 text-yellow-700 font-medium disabled:opacity-60">Mark Under Review</button>
                    <button onClick={() => update(r.id, 'escalated')} disabled={working === r.id} className="px-3 py-1 rounded text-xs bg-orange-100 text-orange-700 font-medium disabled:opacity-60">Escalate</button>
                    <button onClick={() => update(r.id, 'closed')} disabled={working === r.id} className="px-3 py-1 rounded text-xs bg-gray-100 text-gray-600 font-medium disabled:opacity-60">Close</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </SidebarLayout>
  );
}
