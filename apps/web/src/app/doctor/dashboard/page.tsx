'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, Clock3, Download, LockKeyhole, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import CloudDoctorDictation from '@/components/CloudDoctorDictation';
import { onAuthStateChanged, signOut, type User } from '@firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';

type Grant = { id: string; patientName: string; isDemo?: boolean; doctorName: string; scopes: string[]; expiresAt: string; createdAt: string };
type LabVariance = { parameter: string; observedValue: string; referenceRange: string; unit: string; status: 'normal' | 'high' | 'low' | 'critical' };
type SharedRecord = { id: string; title?: string; summary?: string; record_date?: string; file_name?: string | null; simulated?: boolean; ocr_extraction?: { status?: string; lab_variances?: LabVariance[] } | null };
type PatientData = { profile?: Record<string, unknown>; history?: Record<string, string>; records?: SharedRecord[]; aiSummary?: string; aiSummaryGeneratedAt?: string | null; voiceTranscriptionConsent?: boolean; grantId: string; scopes: string[] };
type AbdmDatabase = { id: string; name: string; facility: string; description: string; patientLabel: string; updatedAt: string };
type AbdmResource = { resourceType: string; id: string; code?: { text?: string }; valueQuantity?: { value: number; unit: string }; medicationCodeableConcept?: { text?: string }; effectiveDateTime?: string; authoredOn?: string; status?: string };
type AbdmDatasetView = AbdmDatabase & { bundle: { entry: { resource: AbdmResource }[] } };
type HospitalAssignedPatient = { uin: string; patientName: string; phone?: string | null; abhaId?: string | null; abhaStatus: string; visitReason: string; checkedInAt: string; status: string; records: { id: string; date: string; recordType: string; summary: string }[] };

export default function DoctorDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [doctor, setDoctor] = useState<{ fullName?: string; doctorId?: string; verificationStatus?: string } | null>(null);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [hospitalPatients, setHospitalPatients] = useState<HospitalAssignedPatient[]>([]);
  const [selected, setSelected] = useState<PatientData | null>(null);
  const [busy, setBusy] = useState(true);
  const [savingRecord, setSavingRecord] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [abdmDatabases, setAbdmDatabases] = useState<AbdmDatabase[]>([]);
  const [abdmDataset, setAbdmDataset] = useState<AbdmDatasetView | null>(null);
  const [abdmSearch, setAbdmSearch] = useState('');
  const [abdmError, setAbdmError] = useState('');
  const [abdmBusy, setAbdmBusy] = useState('');
  const [servicePrompt, setServicePrompt] = useState<{ grantId: string; kind: 'lab' | 'medicine'; title: string } | null>(null);
  const [serviceNote, setServiceNote] = useState('');
  const [serviceCity, setServiceCity] = useState('');
  const [servicePincode, setServicePincode] = useState('');
  const [serviceTier, setServiceTier] = useState('');
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [emergencyIdentifier, setEmergencyIdentifier] = useState('');
  const [emergencyReason, setEmergencyReason] = useState('');
  const [emergencyResult, setEmergencyResult] = useState<Record<string, unknown> | null>(null);
  const [serviceBusy, setServiceBusy] = useState(false);
  const [dictatedNote, setDictatedNote] = useState('');
  const load = useCallback(async (current: User) => {
    const response = await fetch('/api/doctor/grants', { headers: { Authorization: `Bearer ${await current.getIdToken()}` }, cache: 'no-store' });
    const result = await response.json();
    if (response.status === 401) { router.replace('/doctor/login'); return; }
    if (response.status === 404 && result.needsDoctorProfile) { router.replace('/doctor/signup'); return; }
    if (!response.ok) throw new Error(result.error || 'Could not load doctor dashboard.');
    setDoctor(result.doctor); setGrants(result.grants || []);
    if (result.doctor?.verificationStatus === 'verified') {
      const headers = { Authorization: `Bearer ${await current.getIdToken()}` };
      const [abdmResponse, hospitalPatientsResponse] = await Promise.all([
        fetch('/api/doctor/abdm', { headers, cache: 'no-store' }),
        fetch('/api/doctor/hospital-patients', { headers, cache: 'no-store' }),
      ]);
      const [abdmResult, hospitalPatientsResult] = await Promise.all([abdmResponse.json(), hospitalPatientsResponse.json()]);
      if (abdmResponse.ok) setAbdmDatabases(abdmResult.datasets || []);
      else setAbdmError(abdmResult.error || 'Could not load ABDM demo access.');
      if (hospitalPatientsResponse.ok) setHospitalPatients(hospitalPatientsResult.patients || []);
    }
  }, [router]);

  useEffect(() => {
    try { return onAuthStateChanged(getFirebaseAuth(), current => { if (!current) router.replace('/doctor/login'); else { setUser(current); void load(current).catch(e => setError(e.message)).finally(() => setBusy(false)); } }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Firebase is not configured.'); setBusy(false); }
  }, [load, router]);

  async function openPatient(grantId: string) {
    if (!user) return;
    setError(''); setNotice(''); setSelected(null);
    try {
      const response = await fetch(`/api/doctor/patient-data?grantId=${encodeURIComponent(grantId)}`, { headers: { Authorization: `Bearer ${await user.getIdToken()}` }, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Access denied.');
      setSelected({ ...result.patient, grantId: result.grant.id, scopes: result.grant.scopes });
      const clinicalText = JSON.stringify(result.patient).toLowerCase();
      if (/cancer|oncolog/.test(clinicalText)) setServicePrompt({ grantId, kind: 'lab', title: 'Cancer follow-up: consider the blood work noted in this record' });
      else if (/blood work|cbc|complete blood count|lab test|laboratory panel/.test(clinicalText)) setServicePrompt({ grantId, kind: 'lab', title: 'The shared clinical notes mention blood work' });
      else if (/medicine|medication|prescription/.test(clinicalText)) setServicePrompt({ grantId, kind: 'medicine', title: 'The shared clinical notes mention medication follow-up' });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open shared information.'); }
  }

  async function addClinicRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !selected) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const payload = Object.fromEntries(form.entries());
    setSavingRecord(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/doctor/patient-records', { method: 'POST', headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, grantId: selected.grantId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not add clinic record.');
      setNotice('Clinic record added to the patient vault. Their saved Gemini summary will refresh on the next dashboard visit if they opted in.');
      formElement.reset();
      setDictatedNote('');
      await openPatient(selected.grantId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not add clinic record.'); }
    finally { setSavingRecord(false); }
  }

  async function downloadRecord(record: SharedRecord) {
    if (!user || !selected) return;
    try {
      const response = await fetch(`/api/records/${encodeURIComponent(record.id)}/file?grantId=${encodeURIComponent(selected.grantId)}`, { headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
      if (!response.ok) { const body = await response.json(); throw new Error(body.error || 'Could not download record.'); }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a'); link.href = url; link.download = record.file_name || record.title || 'health-record'; link.click(); URL.revokeObjectURL(url);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not download record.'); }
  }

  async function openAbdmDatabase(database: AbdmDatabase) {
    if (!user) return;
    setAbdmBusy(database.id); setAbdmError(''); setAbdmDataset(null); setAbdmSearch('');
    try {
      const response = await fetch(`/api/doctor/abdm?datasetId=${encodeURIComponent(database.id)}`, { headers: { Authorization: `Bearer ${await user.getIdToken()}` }, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not open the ABDM demo database.');
      setAbdmDataset(result.dataset);
    } catch (e) { setAbdmError(e instanceof Error ? e.message : 'Could not open the ABDM demo database.'); }
    finally { setAbdmBusy(''); }
  }

  async function submitDemoRequest() {
    if (!user || !servicePrompt) return;
    setServiceBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/doctor/demo-requests', { method: 'POST', headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ grantId: servicePrompt.grantId, kind: servicePrompt.kind, note: serviceNote, city: serviceCity, pincode: servicePincode, cityTier: serviceTier }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not create demo request.');
      setNotice(result.notice); setServicePrompt(null); setServiceNote(''); setServiceCity(''); setServicePincode(''); setServiceTier('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create demo request.'); }
    finally { setServiceBusy(false); }
  }

  async function emergencyLookup() {
    if (!user) return;
    setError(''); setEmergencyResult(null);
    try {
      const response = await fetch('/api/doctor/emergency-lookup', { method: 'POST', headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: emergencyIdentifier, reason: emergencyReason }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Emergency lookup failed.');
      setEmergencyResult(body.result);
    } catch (e) { setError(e instanceof Error ? e.message : 'Emergency lookup failed.'); }
  }

  async function logout() { await signOut(getFirebaseAuth()); router.replace('/doctor/login'); }
  if (busy) return <main className="loading">Loading doctor portalâ€¦</main>;
  return <div className="shell">
    <header className="topbar"><div className="brand"><span className="brand-mark"><Activity size={19}/></span>Zymore for Doctors</div><div className="top-right"><span className="secure"><LockKeyhole size={13}/> Patient-approved access</span><button className="signout-button" onClick={logout}><LogOut size={14}/></button></div></header>
    <main className="main doctor-main">
      <div className="welcome"><div><div className="eyebrow">Clinician workspace</div><h1>Welcome, {doctor?.fullName || 'Doctor'}.</h1><p>Patient information appears here only after the patient shares it with you.</p></div></div>
      {error && <div className="error">{error}</div>}{notice && <div className="success-notice">{notice}</div>}
      <section className="card doctor-status"><div className="doctor-id"><span className="icon-badge"><ShieldCheck size={18}/></span><div><span>Your Zymore doctor ID</span><strong>{doctor?.doctorId || 'Pending'}</strong></div></div><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span className={`verification-badge ${doctor?.verificationStatus === 'verified' ? 'verified' : ''}`}>{doctor?.verificationStatus === 'verified' ? 'Verified' : 'Pending verification'}</span>{doctor?.verificationStatus === 'verified' && <button className="revoke-button" onClick={() => { setEmergencyOpen(true); setEmergencyResult(null); }}>Emergency Lookup Â· Demo</button>}</div></section>
      {doctor?.verificationStatus !== 'verified' ? <section className="card verification-pending"><h2>Identity review in progress</h2><p>Patient information stays unavailable until a restricted reviewer verifies your professional registration. Zymore IDs identify accounts; they do not establish medical licensure.</p><p>For this demo, a reviewer must compare your details with the appropriate professional registry and record a decision at the staff review screen.</p></section> : <div className="doctor-columns">
        <section>{hospitalPatients.length > 0 && <div className="section" style={{ marginTop: 0 }}><div className="section-head"><div><h2>Assigned by hospital</h2><span>Identity and encounter notes are available inside this hospital-linked account. These records are not sent to Gemini.</span></div><span>{hospitalPatients.length}</span></div><div className="doctor-grant-list">{hospitalPatients.map(patient => <article className="card doctor-grant" key={patient.uin}><div className="record-icon"><UserRound size={18}/></div><div className="doctor-grant-info"><h3>{patient.patientName}</h3><p>Hospital UIN: {patient.uin}{patient.abhaId ? ` · ABHA ID: ${patient.abhaId}` : ''}</p><p>{patient.phone ? `Phone: ${patient.phone} · ` : ''}{patient.visitReason || 'Hospital check-in'}</p><span>Checked in {patient.checkedInAt ? new Date(patient.checkedInAt).toLocaleString('en-IN') : 'date unavailable'}</span>{patient.records?.map(record => <div className="doctor-record" key={record.id}><strong>{record.recordType} · {new Date(record.date).toLocaleString('en-IN')}</strong><p>{record.summary || 'No note provided.'}</p></div>)}</div><span className="verification-badge verified">{patient.status}</span></article>)}</div></div>}<div className="section-head"><h2>Patients who shared access</h2><span>{grants.length} active</span></div>{grants.length ? <div className="doctor-grant-list">{grants.map(grant => <article className="card doctor-grant" key={grant.id}><div className="record-icon"><UserRound size={18}/></div><div className="doctor-grant-info"><h3>{grant.patientName}{grant.isDemo && <span className="demo-label">DEMO</span>}</h3><p>Permissions: {grant.scopes.map(scope => scope === 'add_records' ? 'add clinic records' : scope).join(', ')}</p><span><Clock3 size={12}/> Expires {new Date(grant.expiresAt).toLocaleString('en-IN')}</span></div><button className="book" onClick={() => void openPatient(grant.id)}>Open</button></article>)}</div> : <div className="card empty">No active patient permissions.</div>}</section>
        <section className="card shared-patient">{selected ? <>
          <h2>Shared patient information</h2><p className="privacy-inline">Access is time limited and patient controlled. This view was logged.</p>
          {selected.aiSummary && <div className="shared-block"><h3>Patient-approved Gemini summary</h3><p>{selected.aiSummary}</p><small className="privacy-inline">AI-generated explanation, not a diagnosis. Verify against shared records.{selected.aiSummaryGeneratedAt ? ` Saved ${new Date(selected.aiSummaryGeneratedAt).toLocaleString('en-IN')}.` : ''}</small></div>}
          {selected.profile && <div className="shared-block"><h3>Profile</h3>{Object.entries(selected.profile).map(([key, value]) => <p key={key}><strong>{key}</strong>: {String(value || 'Not provided')}</p>)}</div>}
          {selected.history && <div className="shared-block"><h3>Health history provided by patient</h3>{Object.entries(selected.history).map(([key, value]) => <p key={key}><strong>{key}</strong>: {value || 'Not provided'}</p>)}</div>}
          {selected.records && <div className="shared-block"><h3>Shared records</h3>{selected.records.length ? selected.records.map(record => <article className="doctor-record" key={record.id}><p><strong>{record.title || 'Health record'}</strong>{record.simulated && <span className="demo-label">DEMO DATA</span>}<br/>{record.summary}</p>{record.ocr_extraction?.lab_variances?.map((item,index)=><div className={`lab-variance ${item.status}`} key={`${item.parameter}-${index}`}><strong>{item.parameter}</strong><span>{item.observedValue} {item.unit}</span><span>Reference: {item.referenceRange || 'not shown'}</span><b>{item.status.toUpperCase()}</b></div>)}{record.ocr_extraction?.lab_variances?.length ? <small className="privacy-inline">OCR extraction aid; verify against original report.</small> : null}{record.file_name && <button className="text-button" onClick={() => void downloadRecord(record)}><Download size={13}/> Download attached file</button>}</article>) : <p>No records in this scope.</p>}</div>}
          {selected.scopes.includes('add_records') && <div className="shared-block"><h3>Add a clinic record</h3><p className="privacy-inline">The patient explicitly allowed your account to add a note to their vault. Voice dictation inserts text for you to review; it does not generate or prescribe treatment.</p><form className="clinic-record-form" onSubmit={addClinicRecord}><label className="form-field">Record title<input className="input" name="title" maxLength={140} required/></label><label className="form-field">Type<select className="input" name="resourceType"><option>Visit note</option><option>Lab result</option><option>Prescription</option><option>Other clinic record</option></select></label><label className="form-field">Record date<input className="input" name="recordDate" type="date" max={new Date().toISOString().slice(0, 10)} required/></label><fieldset className="vitals-fieldset"><legend>Required patient observations</legend><div className="vitals-grid">{[['systolicBp','Blood pressure — systolic (mmHg)',1,300],['diastolicBp','Blood pressure — diastolic (mmHg)',1,200],['temperatureC','Temperature (°C)',20,50],['oxygenSaturation','Oxygen saturation / SpO₂ (%)',0,100],['pulseBpm','Pulse (bpm)',1,300],['respiratoryRate','Respiratory rate (/min)',1,100]].map(([name,label,min,max]) => <label className="form-field" key={name as string}>{label as string}<input className="input" name={name as string} type="number" min={min as number} max={max as number} step={name === 'temperatureC' ? '0.1' : '1'} required/></label>)}</div></fieldset><label className="form-field">Clinical note<textarea className="input textarea" name="summary" minLength={10} maxLength={3000} value={dictatedNote} onChange={event => setDictatedNote(event.target.value)} required/></label>{selected.voiceTranscriptionConsent === true && user ? <CloudDoctorDictation user={user} grantId={selected.grantId} onTranscript={text => setDictatedNote(previous => previous ? previous + ' ' + text : text)} /> : <p className="privacy-inline">Voice transcription is unavailable because this patient has not opted in. Ask them to enable it in their profile consent settings.</p>}<button className="primary" disabled={savingRecord}>{savingRecord ? 'Savingâ€¦' : 'Add to patient vault'}</button></form></div>}
        </> : <div className="shared-empty"><LockKeyhole size={21}/><h2>Patient details stay private</h2><p>Choose a patient permission to open only the sections they authorized.</p></div>}</section>
      </div>}
      {doctor?.verificationStatus === 'verified' && <section className="section abdm-workspace"><div className="section-head"><div><h2>ABDM demo workspace</h2><span>Admin assigned synthetic FHIR datasets Â· {abdmDatabases.length} available</span></div><span className="demo-label">SIMULATED</span></div>
        <p className="privacy-inline">These server hosted examples are synthetic training data. They are separate from patient shared records and do not connect to ABDM.</p>
        {abdmError && <div className="error">{abdmError}</div>}
        {abdmDatabases.length ? <div className="doctor-grant-list">{abdmDatabases.map(database => <article className="card doctor-grant" key={database.id}><div className="record-icon"><ShieldCheck size={18}/></div><div className="doctor-grant-info"><h3>{database.name}</h3><p>{database.description} Â· {database.facility}</p><span>{database.patientLabel} Â· {new Date(database.updatedAt).toLocaleDateString('en-IN')}</span></div><button className="book" onClick={() => void openAbdmDatabase(database)} disabled={abdmBusy === database.id}>{abdmBusy === database.id ? 'Loadingâ€¦' : 'Open demo data'}</button></article>)}</div> : <div className="card empty">No ABDM demo databases are assigned yet. Ask a staff reviewer to assign one.</div>}
        {abdmDataset && <article className="card shared-patient abdm-dataset-detail"><div className="section-head"><div><h2>{abdmDataset.name}</h2><span>{abdmDataset.patientLabel} Â· {abdmDataset.facility}</span></div><button className="text-button" onClick={() => setAbdmDataset(null)}>Close</button></div><p className="privacy-inline">Synthetic FHIR bundle Â· {abdmDataset.bundle.entry.length} resources Â· {new Date(abdmDataset.updatedAt).toLocaleString('en-IN')}</p><label className="form-field">Filter records<input className="input" value={abdmSearch} onChange={event => setAbdmSearch(event.target.value)} placeholder="Search resource type or name"/></label><div className="shared-block">{abdmDataset.bundle.entry.map(({ resource }) => {
          const title = resource.code?.text || resource.medicationCodeableConcept?.text || resource.resourceType;
          const value = resource.valueQuantity ? `${resource.valueQuantity.value} ${resource.valueQuantity.unit}` : '';
          const haystack = `${resource.resourceType} ${title} ${value}`.toLowerCase();
          if (!haystack.includes(abdmSearch.toLowerCase())) return null;
          return <article className="doctor-record" key={resource.id}><p><strong>{title}</strong><span className="demo-label">{resource.resourceType}</span><br/>{value || `Status: ${resource.status || 'recorded'}`} Â· {resource.effectiveDateTime || resource.authoredOn || 'Date not supplied'}</p></article>;
        })}</div></article>}
      </section>}
      {servicePrompt && <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(12, 25, 35, .55)', display: 'grid', placeItems: 'center', padding: 20 }} role="presentation"><section className="card service-modal" style={{ width: 'min(100%, 560px)', padding: 28, boxShadow: '0 24px 80px rgba(0,0,0,.24)' }} role="dialog" aria-modal="true" aria-labelledby="service-prompt-title"><div className="eyebrow">Suggested next step Â· demo only</div><h2 id="service-prompt-title">{servicePrompt.title}</h2><p>This suggestion comes from the shared synthetic record. Confirm with the patient and use clinical judgment. No real booking or order will be placed.</p><label className="form-field">Demo request note<textarea className="input textarea" value={serviceNote} onChange={event => setServiceNote(event.target.value)} placeholder={servicePrompt.kind === 'lab' ? 'For example, CBC and liver function panel' : 'For example, medication review requested'} maxLength={500}/></label><label className="form-field">City/town<input className="input" value={serviceCity} onChange={event => setServiceCity(event.target.value)} required/></label><label className="form-field">Pincode<input className="input" value={servicePincode} onChange={event => setServicePincode(event.target.value.replace(/\D/g, '').slice(0,6))} required/></label><label className="form-field">City tier<select className="input" value={serviceTier} onChange={event => setServiceTier(event.target.value)} required><option value="">Choose tier</option>{[1,2,3,4].map(tier => <option key={tier}>{tier}</option>)}</select></label><div className="review-actions"><button className="secondary-button" onClick={() => setServicePrompt(null)}>Dismiss</button><button className="book" disabled={serviceBusy || servicePincode.length !== 6 || !serviceCity || !serviceTier} onClick={() => void submitDemoRequest()}>{serviceBusy ? 'Savingâ€¦' : servicePrompt.kind === 'lab' ? 'Request demo lab booking' : 'Request demo medicine'}</button></div></section></div>}
      {emergencyOpen && <div style={{ position: 'fixed', inset: 0, zIndex: 70, background: '#102633aa', display: 'grid', placeItems: 'center', padding: 18 }}><section className="card" style={{ width: 'min(100%, 540px)', padding: 24 }}><h2>Emergency Lookup Â· Simulated</h2><p className="privacy-inline">Opted-in demo profiles only. Lookup is audited with the reason you provide.</p>{emergencyResult ? <div className="shared-block">{Object.entries(emergencyResult).map(([key,value])=><p key={key}><strong>{key}</strong>: {Array.isArray(value) ? JSON.stringify(value) : String(value || 'Not recorded')}</p>)}</div> : <><label className="form-field">Linked demo identifier<input className="input" type="password" inputMode="numeric" maxLength={12} value={emergencyIdentifier} onChange={event => setEmergencyIdentifier(event.target.value.replace(/\D/g,'').slice(0,12))}/></label><label className="form-field">Emergency reason<textarea className="input textarea" minLength={10} maxLength={500} value={emergencyReason} onChange={event => setEmergencyReason(event.target.value)} placeholder="Describe the emergency requiring this limited lookup"/></label></>}<div className="review-actions"><button className="secondary-button" onClick={() => setEmergencyOpen(false)}>Close</button>{!emergencyResult && <button className="revoke-button" disabled={emergencyIdentifier.length!==12 || emergencyReason.trim().length<10} onClick={() => void emergencyLookup()}>Pull emergency summary</button>}</div></section></div>}
      <div className="footer-note">Patient access is logged and can be revoked. Synthetic demo records are labeled and are not real clinical data.</div>
    </main>
  </div>;
}
