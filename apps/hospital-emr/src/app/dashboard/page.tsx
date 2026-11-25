'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getFirebaseAuth } from '@/lib/firebase';
import { onAuthStateChanged } from '@firebase/auth';
import SidebarLayout from '@/components/SidebarLayout';
import Link from 'next/link';
import { UserPlus, UserCheck, FileSearch } from 'lucide-react';

interface CheckIn { id: string; uin: string; visitReason?: string; createdAt?: string; status?: string; }

export default function DashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [checkins, setCheckins] = useState<CheckIn[]>([]);
  const [pendingDoctors, setPendingDoctors] = useState<number | null>(null);
  const [openReports, setOpenReports] = useState<number | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(getFirebaseAuth(), async (u) => {
      if (!u) router.push('/login');
      else {
        const token = await u.getIdToken();
        const headers = { Authorization: `Bearer ${token}` };
        const [checkinResponse, doctorResponse, reportResponse] = await Promise.all([
          fetch('/api/emr/checkins', { headers }).catch(() => null),
          fetch('/api/admin/doctors', { headers }).catch(() => null),
          fetch('/api/admin/reports', { headers }).catch(() => null),
        ]);
        if (checkinResponse?.ok) {
          const rows = await checkinResponse.json();
          setCheckins(Array.isArray(rows) ? rows : []);
        }
        if (doctorResponse?.ok) {
          const result = await doctorResponse.json();
          setPendingDoctors((result.doctors || []).filter((doctor: { verificationStatus?: string }) => doctor.verificationStatus === 'pending').length);
        }
        if (reportResponse?.ok) {
          const result = await reportResponse.json();
          setOpenReports((result.reports || []).filter((report: { status?: string }) => report.status !== 'closed').length);
        }
        setLoading(false);
      }
    });
    return unsub;
  }, [router]);

  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin w-8 h-8 rounded-full border-4 border-teal-500 border-t-transparent"/></div>;

  return (
    <SidebarLayout>
      <div className="p-8">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div><div className="text-[10px] font-bold uppercase tracking-[.14em] text-teal-700">Hospital workspace</div><h1 className="text-2xl font-bold text-gray-900 mt-1 mb-1">Care operations</h1><p className="text-sm text-gray-500 m-0">Manage patient check-ins, doctor access, and review activity.</p></div>
          <span className="hidden sm:inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[10px] font-bold text-amber-800">ABDM DEMO · SYNTHETIC DATA</span>
        </div>
        {/* Stats */}
        <div className="grid grid-cols-3 gap-6 mb-8">
          {[
            { label: 'Recent patient check-ins', value: checkins.length, color: 'bg-white text-teal-800' },
            { label: 'Pending doctor applications', value: pendingDoctors ?? '—', color: 'bg-white text-amber-800' },
            { label: 'Open access reviews', value: openReports ?? '—', color: 'bg-white text-rose-700' },
          ].map(s => (
            <div key={s.label} className={`rounded-2xl border border-gray-100 p-5 shadow-sm ${s.color}`}>
              <div className="text-3xl font-bold">{s.value}</div>
              <div className="text-sm mt-1 font-medium">{s.label}</div>
            </div>
          ))}
        </div>
        {/* Quick Actions */}
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-3 gap-4">
          <Link href="/patients/checkin" className="flex items-center gap-3 bg-white border border-gray-200 rounded-xl p-5 hover:border-teal-400 transition-colors shadow-sm">
            <UserPlus className="text-teal-600" size={24} />
            <div>
              <div className="font-semibold text-gray-900 text-sm">Check In Patient</div>
              <div className="text-xs text-gray-500 mt-0.5">Generate Hospital UIN</div>
            </div>
          </Link>
          <Link href="/doctors/register" className="flex items-center gap-3 bg-white border border-gray-200 rounded-xl p-5 hover:border-teal-400 transition-colors shadow-sm">
            <UserCheck className="text-teal-600" size={24} />
            <div>
              <div className="font-semibold text-gray-900 text-sm">Register Doctor</div>
              <div className="text-xs text-gray-500 mt-0.5">Provision new doctor account</div>
            </div>
          </Link>
          <Link href="/admin/doctors" className="flex items-center gap-3 bg-white border border-gray-200 rounded-xl p-5 hover:border-teal-400 transition-colors shadow-sm">
            <FileSearch className="text-teal-600" size={24} />
            <div>
              <div className="font-semibold text-gray-900 text-sm">Review Applications</div>
              <div className="text-xs text-gray-500 mt-0.5">Approve or reject doctors</div>
            </div>
          </Link>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_.85fr] gap-5 mt-7">
          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-3"><div><h2 className="text-base font-bold text-gray-900 m-0">Recent check-ins</h2><p className="text-xs text-gray-500 mt-1 mb-0">Clinicians receive the Hospital UIN, not the identity mapping.</p></div><Link href="/patients" className="text-xs font-bold text-teal-700">Open queue →</Link></div>
            {checkins.length ? checkins.slice(0, 5).map(item => <div key={item.id} className="flex items-center justify-between gap-3 border-t border-gray-100 py-3"><div><strong className="font-mono text-xs text-teal-800">{item.uin}</strong><p className="text-xs text-gray-500 mt-1 mb-0">{item.visitReason || 'Clinical visit'}</p></div><span className="rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-semibold text-teal-800">{item.status || 'active'}</span></div>) : <div className="py-7 text-center text-xs text-gray-500">No patient check-ins yet. Start one to create a hospital UIN.</div>}
          </section>
          <section className="rounded-2xl border border-teal-100 bg-teal-50 p-5">
            <div className="text-[10px] font-bold uppercase tracking-[.12em] text-teal-800">Hospital Data Manager</div><h2 className="text-base font-bold text-gray-900 mt-2 mb-2">Identity stays at the hospital boundary</h2><p className="text-xs leading-5 text-gray-600">Doctor submissions use the visit UIN. The hospital service attaches the patient identity when creating a synthetic ABDM record.</p><div className="rounded-xl border border-teal-100 bg-white/80 p-3 text-[10px] leading-4 text-gray-600">Demo workflow only. No live ABDM exchange or external hospital system is connected.</div><Link href="/patients/checkin" className="mt-4 inline-flex rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white">Check in a patient</Link>
          </section>
        </div>
      </div>
    </SidebarLayout>
  );
}
