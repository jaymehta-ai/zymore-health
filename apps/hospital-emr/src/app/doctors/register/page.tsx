'use client';
import { useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import SidebarLayout from '@/components/SidebarLayout';

export default function RegisterDoctorPage() {
  const [form, setForm] = useState({ fullName: '', specialty: '', registrationNumber: '', registrationCouncil: '', email: '', temporaryPassword: '', hprId: '' });
  const [result, setResult] = useState<{ doctorId: string } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const fields = [
    { label: 'Full Name', key: 'fullName', required: true },
    { label: 'Specialty', key: 'specialty', required: true },
    { label: 'Registration Number', key: 'registrationNumber', required: true },
    { label: 'Medical Council', key: 'registrationCouncil', required: true },
    { label: 'Email', key: 'email', required: true, type: 'email' },
    { label: 'Temporary Password', key: 'temporaryPassword', required: true, type: 'password' },
    { label: 'HPR ID (optional)', key: 'hprId', required: false },
  ];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const token = await getFirebaseAuth().currentUser?.getIdToken();
      const res = await fetch('/api/emr/doctors/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');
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
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Register New Doctor</h1>
        {result ? (
          <div className="bg-teal-50 border border-teal-200 rounded-2xl p-8 text-center">
            <div className="text-sm text-teal-600 font-medium mb-2">Doctor Registered Successfully</div>
            <div className="text-3xl font-bold text-teal-700 tracking-widest">{result.doctorId}</div>
            <p className="text-sm text-gray-500 mt-3">Verification is pending admin approval. Share credentials with the doctor.</p>
            <button onClick={() => { setResult(null); setForm({ fullName: '', specialty: '', registrationNumber: '', registrationCouncil: '', email: '', temporaryPassword: '', hprId: '' }); }}
              className="mt-5 px-5 py-2 rounded-lg text-white text-sm font-medium" style={{ background: '#0c897d' }}>
              Register Another
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
            {fields.map(f => (
              <div key={f.key}>
                <label className="block text-sm font-medium text-gray-700 mb-1">{f.label}</label>
                <input
                  type={f.type || 'text'}
                  required={f.required}
                  value={(form as Record<string, string>)[f.key]}
                  onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                />
              </div>
            ))}
            {error && <p className="text-red-500 text-sm">{error}</p>}
            <button type="submit" disabled={loading}
              className="w-full text-white py-2.5 rounded-lg font-semibold text-sm disabled:opacity-60"
              style={{ background: '#0c897d' }}>
              {loading ? 'Registering…' : 'Register Doctor'}
            </button>
          </form>
        )}
      </div>
    </SidebarLayout>
  );
}
