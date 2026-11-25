'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getFirebaseAuth } from '@/lib/firebase';
import SidebarLayout from '@/components/SidebarLayout';

export default function CheckInPage() {
  const router = useRouter();
  const [form, setForm] = useState({ patientName: '', abhaId: '', phone: '', visitReason: '', assignedDoctorUid: '', abhaAction: 'skip', simulatedAbhaConsent: false });
  const [doctors, setDoctors] = useState<{ id: string; fullName: string; specialty: string; doctorId: string }[]>([]);
  const [result, setResult] = useState<{ uin: string; abhaId: string | null; abhaStatus: string; assignedDoctorName: string } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getFirebaseAuth().currentUser?.getIdToken().then(async token => {
      const response = await fetch('/api/emr/hospital-doctors', { headers: { Authorization: `Bearer ${token}` } });
      if (response.ok) { const data = await response.json(); setDoctors(data.doctors || []); }
    }).catch(() => undefined);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) { router.push('/login'); return; }
      const token = await user.getIdToken();
      const res = await fetch('/api/emr/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Check-in failed');
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SidebarLayout>
      <div className="p-8 max-w-lg">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Patient Check-In</h1>
        {result ? (
          <div className="bg-teal-50 border border-teal-200 rounded-2xl p-8 text-center">
            <div className="text-sm text-teal-600 font-medium mb-2">Hospital UIN Generated</div>
            <div className="text-4xl font-bold text-teal-700 tracking-widest">{result.uin}</div>
            <p className="text-sm text-gray-500 mt-3">{result.assignedDoctorName} can see the patient name, hospital UIN, and any entered ABHA ID inside this hospital EMR. These hospital records are not sent to Gemini.</p>
            {result.abhaId && <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-left"><div className="text-xs font-bold uppercase tracking-wide text-amber-800">{result.abhaStatus === 'simulated_demo' ? 'Simulated ABHA demo ID' : 'Patient-provided ABHA ID'}</div><div className="mt-1 break-all font-mono text-sm font-semibold text-gray-900">{result.abhaId}</div>{result.abhaStatus === 'simulated_demo' && <p className="mb-0 mt-2 text-xs leading-5 text-amber-800">Demo only. This ID is stored in the mock registry and is not valid on ABDM.</p>}</div>}
            <button onClick={() => { setResult(null); setForm({ patientName: '', abhaId: '', phone: '', visitReason: '', assignedDoctorUid: '', abhaAction: 'skip', simulatedAbhaConsent: false }); }}
              className="mt-5 px-5 py-2 rounded-lg text-white text-sm font-medium" style={{ background: '#0c897d' }}>
              Check In Another Patient
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
            {[
              { label: 'Patient Name', key: 'patientName', required: true, placeholder: 'Full legal name' },
              { label: 'Phone (optional)', key: 'phone', required: false, placeholder: '+91 XXXXXXXXXX' },
              { label: 'Visit Reason', key: 'visitReason', required: true, placeholder: 'e.g. General consultation' },
            ].map(f => (
              <div key={f.key}>
                <label className="block text-sm font-medium text-gray-700 mb-1">{f.label}</label>
                <input
                  type="text"
                  required={f.required}
                  placeholder={f.placeholder}
                  value={form[f.key as 'patientName' | 'phone' | 'visitReason']}
                  onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                />
              </div>
            ))}
            <div><label className="mb-1 block text-sm font-medium text-gray-700">Assigned doctor</label><select value={form.assignedDoctorUid} onChange={e => setForm(prev => ({ ...prev, assignedDoctorUid: e.target.value }))} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" required><option value="">Choose a verified hospital doctor</option>{doctors.map(doctor => <option key={doctor.id} value={doctor.id}>{doctor.fullName}{doctor.specialty ? ` · ${doctor.specialty}` : ''}</option>)}</select>{doctors.length === 0 && <p className="mt-1 text-xs text-amber-700">No verified doctors are linked yet. Link or approve a doctor in Admin first.</p>}</div>
            <fieldset className="space-y-3 rounded-xl border border-gray-200 p-4">
              <legend className="px-1 text-sm font-semibold text-gray-800">ABHA / digital health ID</legend>
              <p className="m-0 text-xs leading-5 text-gray-500">This demo does not connect to ABDM. Do not enter Aadhaar details here.</p>
              <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-700">
                <input type="radio" name="abhaAction" value="existing" checked={form.abhaAction === 'existing'} onChange={() => setForm(prev => ({ ...prev, abhaAction: 'existing', simulatedAbhaConsent: false }))} className="mt-1 accent-teal-700" />
                <span>Patient already has an ABHA ID</span>
              </label>
              {form.abhaAction === 'existing' && <input type="text" aria-label="Existing ABHA ID" placeholder="Enter existing ABHA ID" value={form.abhaId} onChange={e => setForm(prev => ({ ...prev, abhaId: e.target.value }))} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" required />}
              <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-700">
                <input type="radio" name="abhaAction" value="create_demo" checked={form.abhaAction === 'create_demo'} onChange={() => setForm(prev => ({ ...prev, abhaAction: 'create_demo', abhaId: '', simulatedAbhaConsent: false }))} className="mt-1 accent-teal-700" />
                <span>Create a simulated ABHA ID for this demo</span>
              </label>
              {form.abhaAction === 'create_demo' && <label className="ml-6 flex cursor-pointer items-start gap-2 text-xs leading-5 text-gray-600"><input type="checkbox" checked={form.simulatedAbhaConsent} onChange={e => setForm(prev => ({ ...prev, simulatedAbhaConsent: e.target.checked }))} className="mt-1 accent-teal-700" required /><span>The patient agrees to create a fictional demo ID and understands it is not a real ABHA registration.</span></label>}
              <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-700">
                <input type="radio" name="abhaAction" value="skip" checked={form.abhaAction === 'skip'} onChange={() => setForm(prev => ({ ...prev, abhaAction: 'skip', abhaId: '', simulatedAbhaConsent: false }))} className="mt-1 accent-teal-700" />
                <span>Skip for now</span>
              </label>
            </fieldset>
            {error && <p className="text-red-500 text-sm">{error}</p>}
            <button type="submit" disabled={loading}
              className="w-full text-white py-2.5 rounded-lg font-semibold text-sm disabled:opacity-60"
              style={{ background: '#0c897d' }}>
              {loading ? 'Generating UIN…' : 'Check In & Generate UIN'}
            </button>
          </form>
        )}
      </div>
    </SidebarLayout>
  );
}
