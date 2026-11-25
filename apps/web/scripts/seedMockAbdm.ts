import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

function getEnv(name: string) {
  const val = (process.env[name] || process.env[`\uFEFF${name}`])?.trim();
  if (!val) return undefined;
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) return val.slice(1, -1);
  return val;
}

// Load .env.local manually
const envPath = join(__dirname, '../.env.local');
const lines = readFileSync(envPath, 'utf-8').replace(/^\uFEFF/, '').split('\n');
for (const line of lines) {
  const [key, ...parts] = line.split('=');
  if (key && parts.length) process.env[key.trim()] = parts.join('=').trim();
}

const app = getApps().length ? getApps()[0] : initializeApp({
  credential: cert({
    projectId: getEnv('FIREBASE_PROJECT_ID'),
    clientEmail: getEnv('FIREBASE_CLIENT_EMAIL'),
    privateKey: getEnv('FIREBASE_PRIVATE_KEY')?.replace(/\\n/g, '\n'),
  }),
});

const db = getFirestore(app);

const patients = [
  { abhaId: '12-3456-7890-0001', patientName: 'Arjun Sharma', dob: '1992-05-15', gender: 'Male', district: 'Mumbai', state: 'Maharashtra' },
  { abhaId: '12-3456-7890-0002', patientName: 'Priya Nair', dob: '1985-11-22', gender: 'Female', district: 'Bengaluru', state: 'Karnataka' },
  { abhaId: '12-3456-7890-0003', patientName: 'Ravi Kumar', dob: '2008-03-10', gender: 'Male', district: 'Delhi', state: 'Delhi' },
  { abhaId: '12-3456-7890-0004', patientName: 'Sunita Devi', dob: '1970-07-04', gender: 'Female', district: 'Chennai', state: 'Tamil Nadu' },
  { abhaId: '12-3456-7890-0005', patientName: 'Mohammed Farhan', dob: '1998-01-30', gender: 'Male', district: 'Hyderabad', state: 'Telangana' },
];

const records = [
  // Arjun Sharma
  { patient_abha_id: '12-3456-7890-0001', patient_name: 'Arjun Sharma', record_type: 'Observation', hospital_name: 'Apollo Hospitals Mumbai', doctor_name: 'Dr. S. Mehta', fhir: { resourceType: 'Observation', code: { text: 'Hemoglobin' }, valueQuantity: { value: 10.2, unit: 'g/dL' }, interpretation: [{ text: 'LOW — below reference range 13.5-17.5 g/dL' }] }, source: 'mock_seed', createdAt: '2024-08-15T09:30:00Z' },
  { patient_abha_id: '12-3456-7890-0001', patient_name: 'Arjun Sharma', record_type: 'MedicationRequest', hospital_name: 'Apollo Hospitals Mumbai', doctor_name: 'Dr. S. Mehta', fhir: { resourceType: 'MedicationRequest', medicationCodeableConcept: { text: 'Ferrous Sulfate 200mg' }, dosageInstruction: [{ text: 'Once daily with meals for 60 days' }] }, source: 'mock_seed', createdAt: '2024-08-15T09:35:00Z' },
  // Priya Nair
  { patient_abha_id: '12-3456-7890-0002', patient_name: 'Priya Nair', record_type: 'Observation', hospital_name: 'Manipal Hospital Bengaluru', doctor_name: 'Dr. R. Krishnan', fhir: { resourceType: 'Observation', code: { text: 'HbA1c' }, valueQuantity: { value: 7.8, unit: '%' }, interpretation: [{ text: 'HIGH — above target <7.0% for diabetics' }] }, source: 'mock_seed', createdAt: '2024-07-20T11:00:00Z' },
  { patient_abha_id: '12-3456-7890-0002', patient_name: 'Priya Nair', record_type: 'MedicationRequest', hospital_name: 'Manipal Hospital Bengaluru', doctor_name: 'Dr. R. Krishnan', fhir: { resourceType: 'MedicationRequest', medicationCodeableConcept: { text: 'Metformin 500mg' }, dosageInstruction: [{ text: 'Twice daily after meals' }] }, source: 'mock_seed', createdAt: '2024-07-20T11:10:00Z' },
  // Ravi Kumar (minor)
  { patient_abha_id: '12-3456-7890-0003', patient_name: 'Ravi Kumar', record_type: 'Encounter', hospital_name: 'AIIMS Delhi', doctor_name: 'Dr. P. Singh', fhir: { resourceType: 'Encounter', status: 'finished', reasonCode: [{ text: 'Acute Respiratory Infection' }], period: { start: '2024-09-01T14:00:00Z', end: '2024-09-01T15:30:00Z' } }, source: 'mock_seed', createdAt: '2024-09-01T15:30:00Z' },
  // Sunita Devi
  { patient_abha_id: '12-3456-7890-0004', patient_name: 'Sunita Devi', record_type: 'Observation', hospital_name: 'MIOT International Chennai', doctor_name: 'Dr. V. Rajan', fhir: { resourceType: 'Observation', code: { text: 'LDL Cholesterol' }, valueQuantity: { value: 165, unit: 'mg/dL' }, interpretation: [{ text: 'HIGH — above optimal <100 mg/dL' }] }, source: 'mock_seed', createdAt: '2024-06-10T08:00:00Z' },
  { patient_abha_id: '12-3456-7890-0004', patient_name: 'Sunita Devi', record_type: 'MedicationRequest', hospital_name: 'MIOT International Chennai', doctor_name: 'Dr. V. Rajan', fhir: { resourceType: 'MedicationRequest', medicationCodeableConcept: { text: 'Atorvastatin 20mg' }, dosageInstruction: [{ text: 'Once daily at bedtime' }] }, source: 'mock_seed', createdAt: '2024-06-10T08:15:00Z' },
  // Mohammed Farhan
  { patient_abha_id: '12-3456-7890-0005', patient_name: 'Mohammed Farhan', record_type: 'Encounter', hospital_name: 'KIMS Hyderabad', doctor_name: 'Dr. A. Khan', fhir: { resourceType: 'Encounter', status: 'finished', reasonCode: [{ text: 'High fever and body ache' }], period: { start: '2024-10-05T10:00:00Z', end: '2024-10-05T11:00:00Z' } }, source: 'mock_seed', createdAt: '2024-10-05T11:00:00Z' },
];

async function seed() {
  console.log('Seeding mock_abdm_registry...');
  for (const p of patients) {
    await db.collection('mock_abdm_registry').doc(p.abhaId).set({ ...p, createdAt: new Date().toISOString() });
    console.log(`  ✓ ${p.patientName} (${p.abhaId})`);
  }

  console.log('\nSeeding mock_abdm_records...');
  for (const r of records) {
    const ref = db.collection('mock_abdm_records').doc();
    await ref.set(r);
    console.log(`  ✓ ${r.record_type} for ${r.patient_name}`);
  }

  console.log('\n✅ Seeding complete!');
  process.exit(0);
}

seed().catch(e => { console.error(e); process.exit(1); });
