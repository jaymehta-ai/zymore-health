'use client';
import { useEffect, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import { onAuthStateChanged } from '@firebase/auth';
import MobileFrame from '@/components/MobileFrame';
import { Upload, Lock, Unlock } from 'lucide-react';

interface HealthRecord { id: string; title: string; type: string; date: string; privacyTier: string; source: string; summary?: string; hospitalAmendments?: { medications?: { name: string; dosage: string; frequency: string; timing: string; duration: string }[]; amendedAt?: string; reason?: string }[]; }

const tierBadge: Record<string, string> = {
  general: 'bg-green-100 text-green-700',
  private: 'bg-yellow-100 text-yellow-700',
  locked: 'bg-gray-900 text-white',
};

export default function VaultPage() {
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [token, setToken] = useState('');
  const [vaultSession, setVaultSession] = useState('');
  const [loading, setLoading] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinMode, setPinMode] = useState<'none' | 'set' | 'unlock'>('none');
  const [unlocked, setUnlocked] = useState(false);
  const [pinError, setPinError] = useState('');
  const [hasPinSet, setHasPinSet] = useState(false);

  useEffect(() => {
    if (!vaultSession) return;
    const timeout = window.setTimeout(() => {
      setUnlocked(false);
      setVaultSession('');
      setRecords(current => current.filter(record => record.privacyTier !== 'locked'));
    }, 30 * 60 * 1000);
    return () => window.clearTimeout(timeout);
  }, [vaultSession]);

  // Upload form state
  const [uploadForm, setUploadForm] = useState({ title: '', type: '', date: '', privacyTier: 'general' });
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [safetyWarn, setSafetyWarn] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(getFirebaseAuth(), async (u) => {
      if (!u) return;
      const t = await u.getIdToken();
      setToken(t);
      const [recRes, profRes] = await Promise.all([
        fetch('/api/patient/records', { headers: { Authorization: `Bearer ${t}` } }),
        fetch('/api/profile', { headers: { Authorization: `Bearer ${t}` } }),
      ]);
      if (recRes.ok) { const d = await recRes.json(); setRecords(d.records || []); }
      if (profRes.ok) { const p = await profRes.json(); setHasPinSet(Boolean(p.hasVaultPin)); }
      setLoading(false);
    });
    return unsub;
  }, []);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (uploadForm.privacyTier === 'locked' && !safetyWarn) { setSafetyWarn(true); return; }
    setUploading(true);
    const fd = new FormData();
    Object.entries(uploadForm).forEach(([k, v]) => fd.append(k, v));
    if (file) fd.append('file', file);
    const res = await fetch('/api/patient/records', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
    if (res.ok) {
      const { record } = await res.json();
      setRecords(prev => [record, ...prev]);
      setDrawer(false);
      setUploadForm({ title: '', type: '', date: '', privacyTier: 'general' });
      setFile(null);
      setSafetyWarn(false);
    }
    setUploading(false);
  }

  async function setVaultPin() {
    if (pin !== pinConfirm) { setPinError('PINs do not match'); return; }
    if (!/^\d{4}$/.test(pin)) { setPinError('PIN must be 4 digits'); return; }
    const res = await fetch('/api/patient/vault-pin', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ pin }) });
    if (res.ok) { setHasPinSet(true); setPinMode('none'); setPin(''); setPinConfirm(''); setPinError(''); }
  }

  async function unlockVault() {
    if (!/^\d{4}$/.test(pin)) { setPinError('PIN must be 4 digits'); return; }
    const res = await fetch('/api/patient/vault-unlock', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ pin }) });
    if (res.ok) {
      const result = await res.json();
      const session = String(result.sessionToken || '');
      if (!/^[a-f0-9]{64}$/.test(session)) { setPinError('Could not unlock the vault. Please try again.'); return; }
      const recordsResponse = await fetch('/api/patient/records', { headers: { Authorization: `Bearer ${token}`, 'x-vault-session': session } });
      if (!recordsResponse.ok) { setPinError('Could not load the locked vault. Please try again.'); return; }
      const recordData = await recordsResponse.json();
      setRecords(recordData.records || []);
      setVaultSession(session);
      setUnlocked(true);
      setPinMode('none');
      setPin('');
      setPinError('');
    }
    else { setPinError('Incorrect PIN'); }
  }

  const grouped = {
    general: records.filter(r => r.privacyTier === 'general'),
    private: records.filter(r => r.privacyTier === 'private'),
    locked: records.filter(r => r.privacyTier === 'locked'),
  };

  if (loading) return <MobileFrame><div className="flex h-full items-center justify-center"><div className="animate-spin w-8 h-8 rounded-full border-4 border-teal-500 border-t-transparent"/></div></MobileFrame>;

  return (
    <MobileFrame>
      {/* Safety Warning Modal */}
      {safetyWarn && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl p-6 w-full max-w-xs">
            <div className="text-2xl text-center mb-2">⚠️</div>
            <h3 className="font-bold text-gray-900 text-center mb-2">Safety Warning</h3>
            <p className="text-sm text-gray-600 text-center mb-4">This record may contain active medication information. Locking it means doctors cannot access it in an emergency. Are you sure?</p>
            <div className="flex gap-3">
              <button onClick={() => setSafetyWarn(false)} className="flex-1 py-2 rounded-xl border border-gray-200 text-sm font-medium text-gray-700">Cancel</button>
              <button onClick={handleUpload as unknown as React.MouseEventHandler} className="flex-1 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium">Lock Anyway</button>
            </div>
          </div>
        </div>
      )}

      {/* PIN Modal */}
      {pinMode !== 'none' && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end justify-center">
          <div className="bg-white rounded-t-3xl w-full max-w-sm p-6">
            <h3 className="font-bold text-gray-900 text-center mb-4">{pinMode === 'set' ? 'Set Vault PIN' : 'Unlock Vault'}</h3>
            <input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={e => setPin(e.target.value)}
              placeholder="4-digit PIN" className="w-full border border-gray-200 rounded-xl px-4 py-3 text-center text-2xl tracking-widest mb-3 focus:outline-none focus:ring-2 focus:ring-teal-500"/>
            {pinMode === 'set' && (
              <input type="password" inputMode="numeric" maxLength={4} value={pinConfirm} onChange={e => setPinConfirm(e.target.value)}
                placeholder="Confirm PIN" className="w-full border border-gray-200 rounded-xl px-4 py-3 text-center text-2xl tracking-widest mb-3 focus:outline-none focus:ring-2 focus:ring-teal-500"/>
            )}
            {pinError && <p className="text-red-500 text-xs text-center mb-2">{pinError}</p>}
            <div className="flex gap-3">
              <button onClick={() => { setPinMode('none'); setPin(''); setPinConfirm(''); setPinError(''); }} className="flex-1 py-2 rounded-xl border border-gray-200 text-sm font-medium">Cancel</button>
              <button onClick={pinMode === 'set' ? setVaultPin : unlockVault} className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: '#0c897d' }}>
                {pinMode === 'set' ? 'Set PIN' : 'Unlock'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Drawer */}
      {drawer && (
        <div className="fixed inset-0 bg-black/60 z-40 flex items-end justify-center">
          <div className="bg-white rounded-t-3xl w-full max-w-sm p-6 max-h-[80vh] overflow-y-auto">
            <h3 className="font-bold text-gray-900 mb-4">Upload Health Record</h3>
            <form onSubmit={handleUpload} className="space-y-3">
              <input required value={uploadForm.title} onChange={e => setUploadForm(p => ({ ...p, title: e.target.value }))} placeholder="Record Title"
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"/>
              <select value={uploadForm.type} onChange={e => setUploadForm(p => ({ ...p, type: e.target.value }))} required
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
                <option value="">Record Type</option>
                {['Lab Report','Prescription','Discharge Summary','Scan/Imaging','Vaccination','Other'].map(t => <option key={t}>{t}</option>)}
              </select>
              <input type="date" required value={uploadForm.date} onChange={e => setUploadForm(p => ({ ...p, date: e.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"/>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Privacy Tier</label>
                <select value={uploadForm.privacyTier} onChange={e => setUploadForm(p => ({ ...p, privacyTier: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
                  <option value="general">General (default)</option>
                  <option value="private">Private (specialist only)</option>
                  <option value="locked">🔒 Locked (PIN-protected)</option>
                </select>
              </div>
              <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={e => setFile(e.target.files?.[0] || null)}
                className="w-full text-sm text-gray-500 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-teal-50 file:text-teal-700"/>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setDrawer(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700">Cancel</button>
                <button type="submit" disabled={uploading} className="flex-1 py-2.5 rounded-xl text-white text-sm font-semibold disabled:opacity-60" style={{ background: '#0c897d' }}>
                  {uploading ? 'Uploading…' : 'Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="px-5 pt-12 pb-24">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-xl font-bold text-gray-900">Health Vault</h1>
          <button onClick={() => setDrawer(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-white text-sm font-medium" style={{ background: '#0c897d' }}>
            <Upload size={14}/> Upload
          </button>
        </div>

        {/* PIN Section */}
        <div className="bg-gray-50 rounded-2xl p-4 mb-5 flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-gray-800">🔒 Locked Vault</div>
            <div className="text-xs text-gray-500 mt-0.5">{unlocked ? 'Unlocked for this session' : hasPinSet ? 'Enter PIN to view locked records' : 'Set a PIN to protect sensitive records'}</div>
          </div>
          {!unlocked && (
            <button onClick={() => setPinMode(hasPinSet ? 'unlock' : 'set')} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200 text-gray-700 bg-white">
              {hasPinSet ? <><Unlock size={12}/>Unlock</> : <><Lock size={12}/>Set PIN</>}
            </button>
          )}
        </div>

        {/* Records by tier */}
        {(['general', 'private', 'locked'] as const).map(tier => (
          <div key={tier} className="mb-5">
            <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
              {tier === 'locked' ? '🔒 Locked' : tier.charAt(0).toUpperCase() + tier.slice(1)}
            </h2>
            {grouped[tier].length === 0 ? (
              <div className="text-xs text-gray-400 py-2">{tier === 'locked' && !unlocked ? 'Unlock your vault to view locked records.' : `No ${tier} records.`}</div>
            ) : (
              grouped[tier].map(r => (
                (tier !== 'locked' || unlocked) ? (
                  <div key={r.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-3 mb-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-gray-900 text-sm">{r.title}</div>
                        {r.summary && <div className="mt-2 text-xs leading-5 text-gray-600">{r.summary}</div>}
                        {r.hospitalAmendments?.length ? <div className="mt-2 rounded-lg bg-amber-50 p-2 text-xs leading-5 text-amber-900"><strong>Hospital prescription amendment:</strong> {r.hospitalAmendments[r.hospitalAmendments.length - 1].medications?.map(m => `${m.name} ${m.dosage}, ${m.frequency}, ${m.timing}, ${m.duration}`).join('; ') || 'Updated plan'}{r.hospitalAmendments[r.hospitalAmendments.length - 1].reason ? ` · ${r.hospitalAmendments[r.hospitalAmendments.length - 1].reason}` : ''}</div> : null}
                        <div className="text-xs text-gray-400 mt-0.5">{r.type} · {r.date}</div>
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${tierBadge[r.privacyTier]}`}>
                        {r.source}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div key={r.id} className="bg-gray-100 rounded-xl p-3 mb-2 flex items-center gap-3 opacity-60">
                    <Lock size={14} className="text-gray-400"/>
                    <div className="text-sm text-gray-500">Record locked</div>
                  </div>
                )
              ))
            )}
          </div>
        ))}
      </div>
    </MobileFrame>
  );
}
