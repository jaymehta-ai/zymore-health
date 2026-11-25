'use client';
import { useEffect, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import SidebarLayout from '@/components/SidebarLayout';
import Link from 'next/link';

interface Doctor { id: string; fullName: string; specialty: string; doctorId: string; verificationStatus: string; registrationNumber: string; }

export default function DoctorsPage() {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getFirebaseAuth().currentUser?.getIdToken().then(async token => {
      const res = await fetch('/api/admin/doctors', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) { const d = await res.json(); setDoctors(d.doctors || []); }
      setLoading(false);
    });
  }, []);

  const statusColor: Record<string, string> = {
    verified: 'bg-green-100 text-green-700',
    pending: 'bg-yellow-100 text-yellow-700',
    rejected: 'bg-red-100 text-red-700',
  };

  return (
    <SidebarLayout>
      <div className="p-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Doctors</h1>
          <Link href="/doctors/register" className="px-4 py-2 rounded-lg text-white text-sm font-medium" style={{ background: '#0c897d' }}>
            + Register New Doctor
          </Link>
        </div>
        {loading ? (
          <div className="flex justify-center py-16"><div className="animate-spin w-8 h-8 rounded-full border-4 border-teal-400 border-t-transparent"/></div>
        ) : (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>{['Doctor ID', 'Name', 'Specialty', 'Reg. No.', 'Status'].map(h => <th key={h} className="text-left px-4 py-3 font-medium text-gray-600">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {doctors.map(d => (
                  <tr key={d.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs text-gray-500">{d.doctorId}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{d.fullName}</td>
                    <td className="px-4 py-3 text-gray-600">{d.specialty}</td>
                    <td className="px-4 py-3 text-gray-500">{d.registrationNumber}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[d.verificationStatus] || 'bg-gray-100 text-gray-500'}`}>{d.verificationStatus}</span></td>
                  </tr>
                ))}
                {doctors.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">No doctors registered yet.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </SidebarLayout>
  );
}
