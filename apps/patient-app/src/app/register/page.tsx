'use client';
import { useState } from 'react';
import { createUserWithEmailAndPassword } from '@firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import { useRouter } from 'next/navigation';
import MobileFrame from '@/components/MobileFrame';
import Link from 'next/link';

function MockKycModal({ onApprove }: { onApprove: () => void }) {
  const [otp, setOtp] = useState('');
  const [approved, setApproved] = useState(false);

  function instantApprove() {
    setOtp('123456');
    setTimeout(() => { setApproved(true); setTimeout(onApprove, 800); }, 400);
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-end justify-center">
      <div className="bg-white rounded-t-3xl w-full max-w-sm p-6">
        <div className="text-center mb-4">
          <div className="text-2xl mb-2">🇮🇳</div>
          <h2 className="font-bold text-gray-900">Aadhaar Verification</h2>
          <p className="text-sm text-gray-500 mt-1">Enter the OTP sent to your Aadhaar-linked mobile</p>
        </div>
        <input value={otp} onChange={e => setOtp(e.target.value)} maxLength={6} placeholder="6-digit OTP"
          className="w-full border border-gray-200 rounded-xl px-4 py-3 text-center tracking-widest text-lg mb-3 focus:outline-none focus:ring-2 focus:ring-teal-500"/>
        {approved ? (
          <div className="text-center text-green-600 font-semibold text-sm">✓ KYC Verified!</div>
        ) : (
          <button onClick={instantApprove} className="w-full py-3 rounded-xl text-white font-semibold text-sm" style={{ background: '#0c897d' }}>
            Instant Approve (Demo)
          </button>
        )}
        <p className="text-xs text-gray-400 text-center mt-3">This is a mock KYC for demo purposes.</p>
      </div>
    </div>
  );
}

function ParentKycModal({ onApprove }: { onApprove: (data: { guardianName: string; guardianRelationship: string }) => void }) {
  const [guardianName, setGuardianName] = useState('');
  const [guardianRelationship, setGuardianRelationship] = useState('');
  const [step, setStep] = useState<'info' | 'otp'>('info');
  const [otp, setOtp] = useState('');
  const [approved, setApproved] = useState(false);

  function instantApprove() {
    setOtp('654321');
    setTimeout(() => { setApproved(true); setTimeout(() => onApprove({ guardianName, guardianRelationship }), 800); }, 400);
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-end justify-center">
      <div className="bg-white rounded-t-3xl w-full max-w-sm p-6">
        <h2 className="font-bold text-gray-900 text-center mb-1">Parent / Guardian KYC</h2>
        <p className="text-xs text-gray-500 text-center mb-4">Required for minors under DPDP Act, 2023</p>
        {step === 'info' ? (
          <>
            <input value={guardianName} onChange={e => setGuardianName(e.target.value)} placeholder="Guardian Full Name"
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-teal-500"/>
            <select value={guardianRelationship} onChange={e => setGuardianRelationship(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-teal-500">
              <option value="">Relationship</option>
              {['Father','Mother','Legal Guardian','Grandparent','Sibling (18+)'].map(r => <option key={r}>{r}</option>)}
            </select>
            <button onClick={() => setStep('otp')} disabled={!guardianName || !guardianRelationship}
              className="w-full py-3 rounded-xl text-white font-semibold text-sm disabled:opacity-50" style={{ background: '#0c897d' }}>
              Proceed to Aadhaar OTP
            </button>
          </>
        ) : (
          <>
            <input value={otp} onChange={e => setOtp(e.target.value)} maxLength={6} placeholder="Guardian's 6-digit OTP"
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-center tracking-widest text-lg mb-3 focus:outline-none focus:ring-2 focus:ring-teal-500"/>
            {approved ? (
              <div className="text-center text-green-600 font-semibold text-sm">✓ Guardian KYC Verified!</div>
            ) : (
              <button onClick={instantApprove} className="w-full py-3 rounded-xl text-white font-semibold text-sm" style={{ background: '#0c897d' }}>
                Instant Approve (Demo)
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ fullName: '', dob: '', gender: '', phone: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState<'none' | 'kyc' | 'parent'>('none');
  const [pendingUid, setPendingUid] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(getFirebaseAuth(), form.email, form.password);
      setPendingUid(cred.user.uid);
      const dob = new Date(form.dob);
      const age = Math.floor((Date.now() - dob.getTime()) / (1000 * 60 * 60 * 24 * 365.25));
      setModal(age >= 18 ? 'kyc' : 'parent');
    } catch (err: unknown) { setError(err instanceof Error ? err.message : 'Registration failed'); }
    finally { setLoading(false); }
  }

  async function afterKyc(extra: Record<string, unknown> = {}) {
    const user = getFirebaseAuth().currentUser;
    if (!user) throw new Error('Your account was created, but your sign-in session ended. Sign in and finish setting up your profile.');
    const token = await user.getIdToken(true);
    const dob = new Date(form.dob);
    const age = Math.floor((Date.now() - dob.getTime()) / (1000 * 60 * 60 * 24 * 365.25));
    const response = await fetch('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ fullName: form.fullName, dob: form.dob, gender: form.gender, phone: form.phone, kycVerified: true, isMinor: age < 18, ...extra }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : `Could not save your registration details (HTTP ${response.status}).`);
    setModal('none');
    router.push('/onboarding');
  }

  return (
    <MobileFrame>
      {modal === 'kyc' && <MockKycModal onApprove={() => { void afterKyc({}).catch(err => { setModal('none'); setError(err instanceof Error ? err.message : 'Could not save your registration details.'); }); }}/>}
      {modal === 'parent' && <ParentKycModal onApprove={({ guardianName, guardianRelationship }) => { void afterKyc({ guardianKycVerified: true, guardianName, guardianRelationship, isMinor: true }).catch(err => { setModal('none'); setError(err instanceof Error ? err.message : 'Could not save your registration details.'); }); }}/>}
      <div className="px-6 pt-14 pb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Create account</h1>
        <p className="text-gray-500 text-sm mb-6">Your health data, your control.</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}{pendingUid && <div className="mt-2"><Link href="/onboarding" className="font-semibold underline">Continue profile setup</Link></div>}</div>}
          {[
            { label: 'Full Name', key: 'fullName', type: 'text', required: true },
            { label: 'Date of Birth', key: 'dob', type: 'date', required: true },
            { label: 'Phone', key: 'phone', type: 'tel', required: true },
            { label: 'Email', key: 'email', type: 'email', required: true },
            { label: 'Password', key: 'password', type: 'password', required: true },
          ].map(f => (
            <div key={f.key}>
              <label className="block text-sm font-medium text-gray-700 mb-1">{f.label}</label>
              <input type={f.type} required={f.required} value={(form as Record<string, string>)[f.key]}
                onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"/>
            </div>
          ))}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
            <select value={form.gender} onChange={e => setForm(prev => ({ ...prev, gender: e.target.value }))} required
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
              <option value="">Select</option>
              {['Male','Female','Non-binary','Prefer not to say'].map(g => <option key={g}>{g}</option>)}
            </select>
          </div>
          <button type="submit" disabled={loading} className="w-full py-3 rounded-xl text-white font-semibold text-sm disabled:opacity-60" style={{ background: '#0c897d' }}>
            {loading ? 'Creating account…' : 'Register'}
          </button>
        </form>
        <p className="text-center text-sm text-gray-500 mt-5">Already have an account? <Link href="/login" className="font-semibold" style={{ color: '#0c897d' }}>Sign in</Link></p>
      </div>
    </MobileFrame>
  );
}
