/** Synthetic ABDM-style datasets. This module is the mock server's source of truth. */
export type MockAbdmResource = {
  resourceType: string;
  id: string;
  status?: string;
  code?: { text?: string; coding?: { display?: string; code?: string; system?: string }[] };
  effectiveDateTime?: string;
  authoredOn?: string;
  period?: { start?: string };
  interpretation?: { coding?: { display?: string }[] }[];
  serviceProvider?: { display?: string };
  valueQuantity?: { value: number; unit: string; system?: string; code?: string };
  medicationCodeableConcept?: { text?: string };
  dosageInstruction?: { text: string }[];
  [key: string]: unknown;
};

export type MockAbdmDataset = {
  id: string;
  name: string;
  facility: string;
  description: string;
  patientLabel: string;
  patientId: string;
  updatedAt: string;
  bundle: { resourceType: 'Bundle'; id: string; type: 'collection'; timestamp: string; entry: { fullUrl: string; resource: MockAbdmResource }[] };
};

const observation = (id: string, name: string, code: string, value: number, unit: string, date: string): MockAbdmResource => ({
  resourceType: 'Observation', id, status: 'final', code: { text: name, coding: [{ system: 'http://loinc.org', code, display: name }] },
  effectiveDateTime: date, valueQuantity: { value, unit, system: 'http://unitsofmeasure.org', code: unit },
  meta: { tag: [{ system: 'https://zymore.example/demo', code: 'simulated' }] },
});

function dataset(id: string, name: string, facility: string, description: string, patientLabel: string, patientId: string, updatedAt: string, measurements: MockAbdmResource[], medication: string) : MockAbdmDataset {
  const encounterId = `${id}-visit`;
  const entries: MockAbdmDataset['bundle']['entry'] = [
    { fullUrl: `urn:uuid:${patientId}`, resource: { resourceType: 'Patient', id: patientId, name: [{ text: patientLabel }], gender: 'unknown', meta: { tag: [{ system: 'https://zymore.example/demo', code: 'simulated' }] } } },
    { fullUrl: `urn:uuid:${encounterId}`, resource: { resourceType: 'Encounter', id: encounterId, status: 'finished', subject: { reference: `Patient/${patientId}` }, period: { start: updatedAt }, serviceProvider: { display: `${facility} (simulated)` } } },
    ...measurements.map(resource => ({ fullUrl: `urn:uuid:${resource.id}`, resource: { ...resource, subject: { reference: `Patient/${patientId}` }, encounter: { reference: `Encounter/${encounterId}` } } })),
    { fullUrl: `urn:uuid:${id}-report`, resource: { resourceType: 'DiagnosticReport', id: `${id}-report`, status: 'final', code: { text: `${name} summary` }, subject: { reference: `Patient/${patientId}` }, effectiveDateTime: updatedAt, result: measurements.map(item => ({ reference: `Observation/${item.id}` })), conclusion: 'Synthetic demonstration data only. Not a real patient result.' } },
    { fullUrl: `urn:uuid:${id}-medication`, resource: { resourceType: 'MedicationRequest', id: `${id}-medication`, status: 'active', intent: 'order', medicationCodeableConcept: { text: `${medication} (simulated)` }, subject: { reference: `Patient/${patientId}` }, authoredOn: updatedAt.slice(0, 10), dosageInstruction: [{ text: 'Demonstration only; not a real prescription.' }] } },
  ];
  return { id, name, facility, description, patientLabel, patientId, updatedAt, bundle: { resourceType: 'Bundle', id: `zymore-${id}`, type: 'collection', timestamp: updatedAt, entry: entries } };
}

export const MOCK_ABDM_DATABASES: MockAbdmDataset[] = [
  dataset('demo-cardiology', 'Cardiology follow-up', 'Demo Heart Centre', 'Lipid panel and follow-up visit', 'Synthetic patient A', 'synthetic-patient-cardio', '2026-10-20T09:30:00.000Z', [
    observation('cardio-total-cholesterol', 'Total cholesterol', '2093-3', 246, 'mg/dL', '2026-10-20T09:30:00.000Z'),
    observation('cardio-ldl', 'LDL cholesterol', '13457-7', 162, 'mg/dL', '2026-10-20T09:30:00.000Z'),
  ], 'Atorvastatin 10 mg'),
  dataset('demo-diabetes', 'Diabetes review', 'Demo Endocrine Clinic', 'Glucose and HbA1c monitoring visit', 'Synthetic patient B', 'synthetic-patient-diabetes', '2026-10-18T11:15:00.000Z', [
    observation('diabetes-hba1c', 'Hemoglobin A1c', '4548-4', 7.4, '%', '2026-10-18T11:15:00.000Z'),
    observation('diabetes-glucose', 'Fasting glucose', '1558-6', 142, 'mg/dL', '2026-10-18T11:15:00.000Z'),
  ], 'Metformin 500 mg'),
  dataset('demo-respiratory', 'Respiratory clinic', 'Demo Community Hospital', 'Respiratory assessment and oxygen saturation', 'Synthetic patient C', 'synthetic-patient-respiratory', '2026-10-15T08:45:00.000Z', [
    observation('respiratory-spo2', 'Oxygen saturation', '2708-6', 97, '%', '2026-10-15T08:45:00.000Z'),
    observation('respiratory-pulse', 'Heart rate', '8867-4', 78, 'beats/min', '2026-10-15T08:45:00.000Z'),
  ], 'Salbutamol inhaler'),
];

export function getMockAbdmDataset(id: string) {
  return MOCK_ABDM_DATABASES.find(item => item.id === id) || null;
}

export function mockABDMFetch(_userId: string) {
  return MOCK_ABDM_DATABASES[0].bundle;
}
