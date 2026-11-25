'use client';
import { useEffect, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import { onAuthStateChanged } from '@firebase/auth';
import MobileFrame from '@/components/MobileFrame';
import { Clock, X, Plus } from 'lucide-react';

interface Grant { id: string; doctorId: string; scopes: string[]; expiresAt: string; status: string; }

export default function SharePage() {
  const [grants, setGrants] = useState<Grant[]>([]);
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ doctorId: '', scopes: [] as string[], durationHours: 24 });
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const scopeOptions = [
    { key: 'profile', label: 'Basic profile' },
    { key: 'history', label: 'Health history and treatment' },
    { key: 'records', label: 'Medical records' },
    { key: 'add_records', label: 'Allow doctor to add clinic records' },
    { key: 'manage_prescriptions', label: 'Allow linked hospital staff to amend prescriptions' },
  ];

  function toggleScope(scope: string) {
    setForm(current => {
      if (scope === 'manage_prescriptions') {
        if (current.scopes.includes(scope)) return { ...current, scopes: current.scopes.filter(item => item !== scope) };
        return { ...current, scopes: [...new Set([...current.scopes, 'records', scope])] };
      }
      if (scope === 'records' && current.scopes.includes(scope)) return { ...current, scopes: current.scopes.filter(item => !['records', 'manage_prescriptions'].includes(item)) };
      return { ...current, scopes: current.scopes.includes(scope) ? current.scopes.filter(item => item !== scope) : [...current.scopes, scope] };
    });
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(getFirebaseAuth(), async (u) => {
      if (!u) return;
      const t = await u.getIdToken();
      setToken(t);
      const res = await fetch('/api/patient/grants', { headers: { Authorization: `Bearer ${t}` } });
      if (res.ok) { const d = await res.json(); setGrants(d.grants || []); }
      setLoading(false);
    });
    return unsub;
  }, []);

  async function createGrant() {
    setSubmitting(true);
    setError('');
    const res = await fetch('/api/patient/grants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error || 'Failed'); setSubmitting(false); return; }
    setGrants(prev => [data.grant, ...prev]);
    setForm({ doctorId: '', scopes: [], durationHours: 24 });
    setConfirm(false);
    setSubmitting(false);
  }

  async function revokeGrant(id: string) {
    await fetch('/api/patient/grants', { method: 'DELETE', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ grantId: id }) });
    setGrants(prev => prev.filter(g => g.id !== id));
  }

  if (loading) return <MobileFrame><div className="flex h-full items-center justify-center"><div className="animate-spin w-8 h-8 rounded-full border-4 border-teal-500 border-t-transparent"/></div></MobileFrame>;

  return (
    <MobileFrame>
      {confirm && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end justify-center">
          <div className="bg-white rounded-t-3xl w-full max-w-sm p-6">
            <h3 className="font-bold text-gray-900 mb-2">Confirm Data Sharing</h3>
            <p className="text-sm text-gray-600 mb-4">
              You are sharing <span className="font-medium">{form.scopes.join(', ')}</span> with <span className="font-medium">Dr. {form.doctorId}</span> for <span className="font-medium">{form.durationHours} hours</span>.
            </p>
            <p className="mb-4 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">If this doctor is linked to a hospital, authorized staff at that hospital can also access the same shared sections while this permission is active. They can print prescriptions. Prescription amendments are allowed only if you selected that permission; each amendment is recorded with a reason. You can revoke access at any time.</p>
            {error && <p className="text-red-500 text-xs mb-2">{error}</p>}
            <div className="flex gap-3">
              <button onClick={() => setConfirm(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium">Cancel</button>
              <button onClick={createGrant} disabled={submitting} className="flex-1 py-2.5 rounded-xl text-white text-sm font-semibold disabled:opacity-60" style={{ background: '#0c897d' }}>
                {submitting ? 'Sharing…' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="px-5 pt-12 pb-24">
        <h1 className="text-xl font-bold text-gray-900 mb-5">Share with Doctor</h1>

        {/* Active Grants */}
        {grants.filter(g => g.status === 'active').length > 0 && (
          <div className="mb-6">
            <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Active Shares</h2>
            {grants.filter(g => g.status === 'active').map(g => {
              const exp = new Date(g.expiresAt);
              const hoursLeft = Math.max(0, Math.floor((exp.getTime() - Date.now()) / 3600000));
              return (
                <div key={g.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 mb-2 flex items-center justify-between">
                  <div>
                    <div className="font-medium text-gray-900 text-sm">{g.doctorId}</div>
                    <div className="flex items-center gap-1 text-xs text-gray-400 mt-0.5">
                      <Clock size={10}/>{hoursLeft}h left · {g.scopes.join(', ')}
                    </div>
                  </div>
                  <button onClick={() => revokeGrant(g.id)} className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100">
                    <X size={14}/>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* New Grant Form */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <h2 className="font-semibold text-gray-800 mb-4">Share with a Doctor</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Doctor ZMD ID</label>
              <input value={form.doctorId} onChange={e => setForm(p => ({ ...p, doctorId: e.target.value }))} placeholder="ZMD-XXXXXX"
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"/>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Scopes</label>
              <div className="space-y-2">
                {scopeOptions.map(({ key, label }) => (
                  <label key={key} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={form.scopes.includes(key)} onChange={() => toggleScope(key)}
                      className="rounded text-teal-600"/>
                    {label}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Duration: {form.durationHours}h</label>
              <input type="range" min={1} max={168} value={form.durationHours} onChange={e => setForm(p => ({ ...p, durationHours: Number(e.target.value) }))}
                className="w-full accent-teal-600"/>
              <div className="flex justify-between text-xs text-gray-400 mt-1"><span>1h</span><span>168h (7 days)</span></div>
            </div>
            <button onClick={() => setConfirm(true)} disabled={!form.doctorId || form.scopes.length === 0}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-white text-sm font-semibold disabled:opacity-50"
              style={{ background: '#0c897d' }}>
              <Plus size={15}/> Share Records
            </button>
          </div>
        </div>
      </div>
    </MobileFrame>
  );
}
