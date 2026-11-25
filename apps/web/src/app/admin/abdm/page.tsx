'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Activity, Database, LockKeyhole, ShieldCheck } from 'lucide-react';
import { onAuthStateChanged, type User } from '@firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';

type DatabaseInfo = { id: string; name: string; facility: string; description: string; patientLabel: string; updatedAt: string };
type Doctor = { uid: string; fullName: string; doctorId: string; specialty?: string };
type AccessGrant = { id: string; doctor_uid: string; dataset_id: string; status: string };
type DemoAccount = { role: string; email: string; password: string };

export default function AbdmAccessAdmin() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [databases, setDatabases] = useState<DatabaseInfo[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [selectedDoctor, setSelectedDoctor] = useState('');
  const [busy, setBusy] = useState(true);
  const [working, setWorking] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [seedBusy, setSeedBusy] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  async function load(current: User) {
    const response = await fetch('/api/admin/abdm', { headers: { Authorization: `Bearer ${await current.getIdToken()}` }, cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not load ABDM demo access.');
    setDatabases(result.databases || []); setDoctors(result.doctors || []); setGrants(result.grants || []);
    setSelectedDoctor(currentDoctor => currentDoctor || result.doctors?.[0]?.uid || '');
  }

  useEffect(() => onAuthStateChanged(getFirebaseAuth(), current => {
    if (!current) { router.replace('/login'); return; }
    setUser(current);
    void load(current).catch(e => setError(e instanceof Error ? e.message : 'Could not load ABDM demo access.')).finally(() => setBusy(false));
  }), [router]);

  async function updateAccess(database: DatabaseInfo, action: 'grant' | 'revoke') {
    if (!user || !selectedDoctor) return;
    const key = `${selectedDoctor}:${database.id}`;
    setWorking(key); setError(''); setNotice('');
    try {
      const response = await fetch('/api/admin/abdm', { method: 'POST', headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ doctorUid: selectedDoctor, datasetId: database.id, action }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update access.');
      setNotice(`${database.name} ${action === 'grant' ? 'assigned to' : 'removed from'} ${doctors.find(doctor => doctor.uid === selectedDoctor)?.fullName || 'doctor'}.`);
      await load(user);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not update access.'); }
    finally { setWorking(''); }
  }

  async function seedInvestorDemo() {
    if (!user) return;
    setSeedBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/admin/demo/seed', { method: 'POST', headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not prepare investor demo.');
      setDemoAccounts(result.accounts || []); setNotice(result.notice || 'Investor demo is ready.'); await load(user);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not prepare investor demo.'); }
    finally { setSeedBusy(false); }
  }

  if (busy) return <main className="loading">Loading ABDM demo access…</main>;
  const selected = doctors.find(doctor => doctor.uid === selectedDoctor);
  return <div className="shell"><header className="topbar"><div className="brand"><span className="brand-mark"><Activity size={19}/></span>Zymore review</div><nav className="top-right"><Link href="/admin/doctors" className="top-link">Doctor applications</Link><Link href="/admin/reports" className="top-link">Access concerns</Link></nav></header>
    <main className="main access-main"><div className="welcome"><div><div className="eyebrow">Restricted staff workspace</div><h1>ABDM demo access</h1><p>Assign synthetic ABDM datasets to verified doctors for the demo.</p></div></div>
      {error && <div className="error">{error}</div>}{notice && <div className="success-notice">{notice}</div>}
      <section className="card access-form-card"><div className="section-head"><div><h2>Investor demo accounts</h2><span>Prepare one verified doctor and three synthetic patients</span></div><button className="book" onClick={() => void seedInvestorDemo()} disabled={seedBusy}>{seedBusy ? 'Preparing…' : 'Seed / refresh demo'}</button></div><p className="privacy-inline">Creates Firebase sign-in accounts, complex fictional histories, shared patient access, and all three ABDM demo assignments. ABDM identity is simulated.</p>{demoAccounts.length > 0 && <div className="doctor-grant-list">{demoAccounts.map(account => <article className="card doctor-grant" key={account.email}><div className="doctor-grant-info"><h3>{account.role}: {account.email}</h3><p>Demo password: <strong>{account.password}</strong></p></div></article>)}</div>}</section>
      <section className="card access-form-card"><label className="form-field">Verified doctor<select className="input" value={selectedDoctor} onChange={event => setSelectedDoctor(event.target.value)} disabled={!doctors.length}><option value="">{doctors.length ? 'Choose a doctor' : 'No verified doctors yet'}</option>{doctors.map(doctor => <option key={doctor.uid} value={doctor.uid}>{doctor.fullName} · {doctor.doctorId}{doctor.specialty ? ` · ${doctor.specialty}` : ''}</option>)}</select></label>
        <p className="privacy-inline"><LockKeyhole size={13}/> Assignments are for synthetic demo records only. They do not grant access to patient-owned records or override patient consent.</p></section>
      <div className="doctor-grant-list">{databases.map(database => {
        const granted = grants.some(grant => grant.doctor_uid === selectedDoctor && grant.dataset_id === database.id && grant.status === 'active');
        const action = granted ? 'revoke' : 'grant';
        return <article className="card verification-pending" key={database.id}><div className="section-head"><h2><Database size={17}/> {database.name}</h2><span className={granted ? 'verification-badge verified' : 'verification-badge'}>{granted ? 'Assigned' : 'Not assigned'}</span></div><p>{database.description}</p><p>{database.facility} · {database.patientLabel} · Updated {new Date(database.updatedAt).toLocaleDateString('en-IN')}</p><div className="review-actions"><button className={granted ? 'revoke-button' : 'book'} disabled={!selectedDoctor || working === `${selectedDoctor}:${database.id}`} onClick={() => void updateAccess(database, action)}>{working === `${selectedDoctor}:${database.id}` ? 'Saving…' : granted ? 'Remove access' : 'Grant access'}</button></div></article>;
      })}</div>
      <p className="footer-note"><ShieldCheck size={14}/> {selected ? `Managing demo access for ${selected.fullName} (${selected.doctorId}).` : 'Choose a verified doctor to manage dataset access.'} Each grant and revocation is recorded in the access audit log.</p>
    </main></div>;
}
