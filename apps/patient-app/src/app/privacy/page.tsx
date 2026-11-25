'use client';
import { useEffect, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import { onAuthStateChanged } from '@firebase/auth';
import MobileFrame from '@/components/MobileFrame';

interface AuditEntry { id: string; event: string; doctorId?: string; timestamp: string; }
interface Consents { aiSummaries: boolean; ocrEnabled: boolean; doctorSharing: boolean; voiceTranscription: boolean; emergencyAccess: boolean; marketplace: boolean; }

export default function PrivacyPage() {
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [consents, setConsents] = useState<Consents>({ aiSummaries: true, ocrEnabled: true, doctorSharing: true, voiceTranscription: false, emergencyAccess: false, marketplace: false });
  const [token, setToken] = useState('');
  const [deleteModal, setDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(getFirebaseAuth(), async (u) => {
      if (!u) return;
      const t = await u.getIdToken();
      setToken(t);
      const [profRes, auditRes] = await Promise.all([
        fetch('/api/profile', { headers: { Authorization: `Bearer ${t}` } }),
        fetch('/api/patient/audit', { headers: { Authorization: `Bearer ${t}` } }),
      ]);
      if (profRes.ok) { const p = await profRes.json(); if (p.consents) setConsents(p.consents); }
      if (auditRes.ok) { const a = await auditRes.json(); setAuditLog(a.entries || []); }
    });
    return unsub;
  }, []);

  async function saveConsents(updated: Consents) {
    setConsents(updated);
    await fetch('/api/profile', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ consents: updated }) });
  }

  async function deleteAccount() {
    setDeleting(true);
    await fetch('/api/patient/delete-account', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    await getFirebaseAuth().signOut();
    window.location.href = '/login';
  }

  const consentItems: { key: keyof Consents; label: string; desc: string }[] = [
    { key: 'aiSummaries', label: 'AI Health Summaries', desc: 'Gemini generates health insights from your records' },
    { key: 'ocrEnabled', label: 'Document OCR', desc: 'AI reads and extracts text from uploaded documents' },
    { key: 'doctorSharing', label: 'Doctor Sharing', desc: 'Allow sharing records with verified doctors' },
    { key: 'voiceTranscription', label: 'Doctor voice transcription', desc: 'A verified doctor can send recorded audio to Google Cloud Speech-to-Text; the resulting transcript alone goes to Gemini to draft consultation fields. Zymore does not save audio, and the doctor reviews and submits the draft.' },
    { key: 'emergencyAccess', label: 'Emergency Pull', desc: 'Allow emergency services to pull critical records' },
    { key: 'marketplace', label: 'Health Marketplace', desc: 'Share anonymized data for research (opt-in)' },
  ];

  return (
    <MobileFrame>
      {deleteModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl p-6 w-full max-w-xs">
            <div className="text-2xl text-center mb-2">🗑️</div>
            <h3 className="font-bold text-gray-900 text-center mb-2">Delete Account</h3>
            <p className="text-sm text-gray-600 text-center mb-4">This will permanently delete all your health records, grants, and account data. This cannot be undone.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteModal(false)} className="flex-1 py-2 rounded-xl border border-gray-200 text-sm font-medium">Cancel</button>
              <button onClick={deleteAccount} disabled={deleting} className="flex-1 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold disabled:opacity-60">
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="px-5 pt-12 pb-24">
        <h1 className="text-xl font-bold text-gray-900 mb-1">Privacy Center</h1>
        <p className="text-xs text-gray-400 mb-5">DPDP Act, 2023 compliant · You control your data</p>

        {/* Consent Notice */}
        <div className="bg-blue-50 rounded-2xl p-4 mb-5 border border-blue-100">
          <div className="text-xs font-semibold text-blue-700 mb-1">आपकी सहमति / Your Consent</div>
          <p className="text-xs text-gray-600 leading-relaxed">आपका डेटा आपका है। Zymore केवल आपकी अनुमति से आपके स्वास्थ्य डेटा का उपयोग करता है। Your data belongs to you. Zymore uses your health data only with your explicit consent.</p>
        </div>

        {/* Toggles */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-5">
          <h2 className="font-semibold text-gray-800 mb-3 text-sm">Consent Settings</h2>
          <div className="space-y-4">
            {consentItems.map(({ key, label, desc }) => (
              <div key={key} className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-gray-800">{label}</div>
                  <div className="text-xs text-gray-400 mt-0.5">{desc}</div>
                </div>
                <button
                  onClick={() => saveConsents({ ...consents, [key]: !consents[key] })}
                  className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${consents[key] ? 'bg-teal-600' : 'bg-gray-200'}`}>
                  <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${consents[key] ? 'translate-x-5' : ''}`}/>
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Access Log */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-5">
          <h2 className="font-semibold text-gray-800 mb-3 text-sm">Access Log</h2>
          {auditLog.length === 0 ? (
            <p className="text-xs text-gray-400">No access events recorded.</p>
          ) : (
            <div className="space-y-2">
              {auditLog.slice(0, 10).map(e => (
                <div key={e.id} className="flex items-center justify-between text-xs">
                  <span className="text-gray-700">{e.event.replace(/_/g, ' ')}{e.doctorId ? ` · Dr. ${e.doctorId}` : ''}</span>
                  <span className="text-gray-400">{new Date(e.timestamp).toLocaleDateString('en-IN')}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right to Erasure */}
        <div className="bg-red-50 rounded-2xl border border-red-100 p-4 mb-5">
          <h2 className="font-semibold text-red-800 mb-1 text-sm">Right to Erasure</h2>
          <p className="text-xs text-gray-600 mb-3">Under DPDP Act § 12, you can request deletion of all your personal data.</p>
          <button onClick={() => setDeleteModal(true)} className="w-full py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold">
            Delete My Account & All Data
          </button>
        </div>

        {/* Footer */}
        <div className="text-center text-xs text-gray-400 leading-relaxed">
          <p className="font-medium text-gray-500">Grievance Officer</p>
          <p>privacy@zymore.in</p>
          <p>Zymore Health Pvt. Ltd., Mumbai 400001</p>
        </div>
      </div>
    </MobileFrame>
  );
}
