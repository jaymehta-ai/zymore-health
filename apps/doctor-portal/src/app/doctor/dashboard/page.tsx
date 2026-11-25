'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getFirebaseAuth } from '@/lib/firebase';
import { onAuthStateChanged } from '@firebase/auth';
import Link from 'next/link';
import { Clock, ChevronRight, ShieldCheck, AlertCircle } from 'lucide-react';

interface Grant { id: string; uin: string; scopes: string[]; expiresAt: string; patientUid?: string; }
interface DoctorProfile { fullName: string; doctorId: string; specialty: string; verificationStatus: string; createdByHospital?: boolean; }
interface HospitalPatient { uin: string; patientName: string; phone?: string | null; abhaId?: string | null; abhaStatus: string; visitReason: string; checkedInAt: string; records: { id: string; date: string; type: string; summary: string; simulated?: boolean }[]; }

export default function DoctorDashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<DoctorProfile | null>(null);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [hospitalPatients, setHospitalPatients] = useState<HospitalPatient[]>([]);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState('');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const unsub = onAuthStateChanged(getFirebaseAuth(), async (u) => {
      if (!u) { router.push('/doctor/login'); return; }
      setLoading(true);
      setLoadError('');
      try {
        const t = await u.getIdToken();
        if (cancelled) return;
        setToken(t);
        const [profRes, grantsRes] = await Promise.all([
          fetch('/api/doctor/profile', { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' }),
          fetch('/api/doctor/grants', { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' }),
        ]);
        const profBody = await profRes.json().catch(() => ({}));
        const grantsBody = await grantsRes.json().catch(() => ({}));
        if (!profRes.ok) throw new Error(profBody.error || `Doctor profile request failed (HTTP ${profRes.status}).`);
        if (!grantsRes.ok) throw new Error(grantsBody.error || `Patient permissions request failed (HTTP ${grantsRes.status}).`);
        const doctorProfile = profBody as DoctorProfile;
        if (cancelled) return;
        setProfile(doctorProfile);
        setGrants(Array.isArray(grantsBody.grants) ? grantsBody.grants : []);
        if (doctorProfile.verificationStatus === 'verified') {
          const hospitalRes = await fetch('/api/doctor/hospital-patients', { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' });
          const hospitalBody = await hospitalRes.json().catch(() => ({}));
          if (!hospitalRes.ok) throw new Error(hospitalBody.error || `Hospital patient list request failed (HTTP ${hospitalRes.status}).`);
          if (cancelled) return;
          setHospitalPatients(Array.isArray(hospitalBody.patients) ? hospitalBody.patients : []);
        } else {
          setHospitalPatients([]);
        }
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Could not load the patient workspace.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    });
    return () => { cancelled = true; unsub(); };
  }, [router]);

  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin w-8 h-8 rounded-full border-4 border-teal-500 border-t-transparent"/></div>;

  return (
    <div className="doctor-portal-page min-h-screen bg-gray-50">
      {/* Header */}
      <header className="doctor-portal-header bg-white border-b border-gray-100 px-8 py-4 flex items-center justify-between">
        <span className="font-bold text-lg text-gray-900"><span className="doctor-brand-mark">✚</span>Zymore <span className="text-teal-600">Doctor Portal</span></span>
        {profile && (
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-sm font-medium text-gray-900">{profile.fullName}</div>
              <div className="text-xs text-gray-500">{profile.specialty} · {profile.doctorId}</div>
            </div>
            {profile.verificationStatus === 'verified' ? (
              <span className="flex items-center gap-1 text-xs text-green-700 bg-green-100 px-2 py-1 rounded-full"><ShieldCheck size={12}/>Verified</span>
            ) : (
              <span className="flex items-center gap-1 text-xs text-yellow-700 bg-yellow-100 px-2 py-1 rounded-full"><AlertCircle size={12}/>Pending</span>
            )}
          </div>
        )}
      </header>

      <div className="doctor-portal-content max-w-5xl mx-auto p-8">
        {loadError && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><span><strong>Patient data could not be loaded.</strong> {loadError}</span><button type="button" onClick={() => window.location.reload()} className="rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-800">Retry</button></div>}
        {profile?.verificationStatus !== 'verified' ? (
          <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-6 text-center">
            <AlertCircle className="mx-auto text-yellow-500 mb-3" size={32}/>
            <h2 className="font-semibold text-yellow-800">Identity Review In Progress</h2>
            <p className="text-sm text-yellow-700 mt-1">Your account is pending verification by hospital admin. You will be able to see patients once verified.</p>
          </div>
        ) : (
          <>
            <div className="flex items-end justify-between gap-4 mb-6"><div><div className="text-[10px] font-bold uppercase tracking-[.14em] text-teal-700">Clinical workspace</div><h1 className="text-2xl font-bold text-gray-900 mt-1 mb-1">Patient queue</h1><p className="text-sm text-gray-500 m-0">Open only the records patients have explicitly shared with you.</p></div><span className="rounded-full border border-teal-100 bg-teal-50 px-3 py-1.5 text-[10px] font-bold text-teal-800">{grants.length} active permission{grants.length === 1 ? '' : 's'}</span></div>
            {profile?.createdByHospital === true && hospitalPatients.length === 0 && !loadError && <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">No hospital-assigned patients were found for this doctor account. The Hospital EMR must assign its check-ins to this same Firebase doctor account.</div>}
            {hospitalPatients.length > 0 && <section className="mb-7"><div className="mb-3 flex items-end justify-between"><div><h2 className="mb-1 text-base font-bold text-gray-900">Assigned by hospital</h2><p className="m-0 text-xs text-gray-500">Hospital identity and encounter notes are available only to your verified linked account. They are not sent to Gemini.</p></div><span className="text-xs font-semibold text-teal-800">{hospitalPatients.length} patient(s)</span></div><div className="space-y-3">{hospitalPatients.map(patient => <article key={patient.uin} className="rounded-xl border border-teal-100 bg-white p-4 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="m-0 text-sm font-bold text-gray-900">{patient.patientName}</h3><p className="mb-0 mt-1 font-mono text-xs text-teal-800">Hospital UIN: {patient.uin}{patient.abhaId ? ` · ABHA: ${patient.abhaId}${patient.abhaStatus === 'simulated_demo' ? ' (simulated demo)' : ''}` : ''}</p><p className="mb-0 mt-1 text-xs text-gray-500">{patient.phone ? `Phone: ${patient.phone} · ` : ''}{patient.visitReason || 'Hospital check-in'} · {patient.checkedInAt ? new Date(patient.checkedInAt).toLocaleString('en-IN') : 'date unavailable'}</p></div><span className="rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-semibold text-teal-800">Hospital EMR</span></div>{patient.records?.map(record => <div key={record.id} className="mt-3 border-t border-gray-100 pt-3"><strong className="text-xs text-gray-700">{record.type} · {record.date ? new Date(record.date).toLocaleString('en-IN') : 'date unavailable'} {record.simulated && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[9px] text-amber-800">SYNTHETIC DEMO</span>}</strong><p className="mb-0 mt-1 whitespace-pre-line text-xs leading-5 text-gray-600">{record.summary || 'No encounter note saved.'}</p></div>)}</article>)}</div></section>}
            {grants.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-400">No active patient grants. Patients appear here after they share records with this verified doctor account.</div>
            ) : (
              <div className="space-y-3">
                {grants.map(g => {
                  const exp = new Date(g.expiresAt);
                  const hoursLeft = Math.max(0, Math.floor((exp.getTime() - Date.now()) / 3600000));
                  return (
                    <div key={g.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 flex items-center justify-between">
                      <div>
                        <div className="font-mono font-bold text-teal-700 text-lg">{g.uin || g.patientUid}</div>
                        <div className="text-xs text-gray-500 mt-1 flex items-center gap-1"><Clock size={11}/>{hoursLeft}h remaining · {g.scopes.join(', ')}</div>
                      </div>
                      <Link href={`/doctor/consultation/${g.id}`} className="flex items-center gap-1 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700">
                        Open Consultation <ChevronRight size={15}/>
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
