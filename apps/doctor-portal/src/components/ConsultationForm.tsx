'use client';
import { useState } from 'react';
import { Plus, X } from 'lucide-react';

export interface ClinicalForm {
  demographics: { gender: string; age: string; weightKg: string };
  vitals: { systolicBp: string; diastolicBp: string; temperatureC: string; oxygenSaturation: string; pulseBpm: string; respiratoryRate: string };
  complaints: string[];
  medications: { name: string; dosage: string; frequency: string; timing: string; duration: string }[];
  followUpAndLabs: { condition: string; tests: string }[];
  clinicalNotes: string;
}

interface Props {
  form: ClinicalForm;
  onChange: (f: ClinicalForm) => void;
}

export default function ConsultationForm({ form, onChange }: Props) {
  const [complaint, setComplaint] = useState('');

  function set(path: string, value: unknown) {
    const parts = path.split('.');
    const updated = JSON.parse(JSON.stringify(form));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let obj: any = updated;
    for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
    obj[parts[parts.length - 1]] = value;
    onChange(updated);
  }

  return (
    <div className="space-y-6 mt-6">
      <section>
        <h3 className="font-semibold text-gray-800 mb-1">Required vitals</h3>
        <p className="text-xs text-gray-500 mb-3">Review the values measured during this consultation. Keep N/A where a value was not stated or measured.</p>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {([
            ['systolicBp', 'Systolic BP (mmHg)', 1, 300],
            ['diastolicBp', 'Diastolic BP (mmHg)', 1, 200],
            ['temperatureC', 'Temperature (°C)', 20, 50],
            ['oxygenSaturation', 'Oxygen saturation (SpO₂ %)', 0, 100],
            ['pulseBpm', 'Pulse (bpm)', 1, 300],
            ['respiratoryRate', 'Respiratory rate (/min)', 1, 100],
          ] as const).map(([key, label]) => <label key={key} className="block text-xs font-medium text-gray-600">{label}<input type="text" inputMode="decimal" required value={form.vitals[key]} onChange={e => set(`vitals.${key}`, e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"/></label>)}
        </div>
      </section>
      {/* Demographics */}
      <section>
        <h3 className="font-semibold text-gray-800 mb-3">Demographics</h3>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Gender</label>
            <select value={form.demographics.gender} onChange={e => set('demographics.gender', e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
              <option value="">Choose one</option>
              <option value="N/A">N/A</option>
              {['Male','Female','Non-binary','Other'].map(g => <option key={g}>{g}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Age</label>
            <input type="text" inputMode="numeric" value={form.demographics.age} onChange={e => set('demographics.age', e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="Years"/>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Weight (kg)</label>
            <input type="text" inputMode="decimal" value={form.demographics.weightKg} onChange={e => set('demographics.weightKg', e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="kg"/>
          </div>
        </div>
      </section>

      {/* Complaints */}
      <section>
        <h3 className="font-semibold text-gray-800 mb-3">Chief Complaints</h3>
        <div className="flex gap-2 mb-2">
          <input value={complaint} onChange={e => setComplaint(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && complaint.trim()) { onChange({ ...form, complaints: [...form.complaints, complaint.trim()] }); setComplaint(''); } }}
            className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="Type complaint and press Enter"/>
          <button onClick={() => { if (complaint.trim()) { onChange({ ...form, complaints: [...form.complaints, complaint.trim()] }); setComplaint(''); } }}
            className="px-3 py-2 rounded-lg bg-teal-600 text-white text-sm"><Plus size={16}/></button>
        </div>
        <div className="flex flex-wrap gap-2">
          {form.complaints.map((c, i) => (
            <span key={i} className="flex items-center gap-1 bg-teal-50 text-teal-700 px-3 py-1 rounded-full text-sm">
              {c}
              <button onClick={() => onChange({ ...form, complaints: form.complaints.filter((_, j) => j !== i) })}><X size={12}/></button>
            </span>
          ))}
        </div>
      </section>

      {/* Medications */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-gray-800">Medications</h3>
          <button onClick={() => onChange({ ...form, medications: [...form.medications, { name: '', dosage: '', frequency: '', timing: '', duration: '' }] })}
            className="flex items-center gap-1 text-sm text-teal-600 hover:text-teal-700"><Plus size={14}/>Add</button>
        </div>
        {form.medications.map((m, i) => (
          <div key={i} className="grid grid-cols-5 gap-2 mb-2">
            {(['name','dosage','frequency','timing','duration'] as const).map(f => (
              <input key={f} value={m[f]} onChange={e => { const meds = [...form.medications]; meds[i] = { ...meds[i], [f]: e.target.value }; onChange({ ...form, medications: meds }); }}
                className="border border-gray-200 rounded px-2 py-1.5 text-xs" placeholder={f.charAt(0).toUpperCase() + f.slice(1)}/>
            ))}
            <button onClick={() => onChange({ ...form, medications: form.medications.filter((_, j) => j !== i) })} className="text-red-400 text-xs">Remove</button>
          </div>
        ))}
      </section>

      {/* Follow-up & Labs */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-gray-800">Follow-up & Labs</h3>
          <button onClick={() => onChange({ ...form, followUpAndLabs: [...form.followUpAndLabs, { condition: '', tests: '' }] })}
            className="flex items-center gap-1 text-sm text-teal-600"><Plus size={14}/>Add</button>
        </div>
        {form.followUpAndLabs.map((f, i) => (
          <div key={i} className="flex gap-2 mb-2">
            <input value={f.condition} onChange={e => { const fl = [...form.followUpAndLabs]; fl[i] = { ...fl[i], condition: e.target.value }; onChange({ ...form, followUpAndLabs: fl }); }}
              className="flex-1 border border-gray-200 rounded px-2 py-1.5 text-xs" placeholder="Condition (e.g. If fever not down by day 2)"/>
            <input value={f.tests} onChange={e => { const fl = [...form.followUpAndLabs]; fl[i] = { ...fl[i], tests: e.target.value }; onChange({ ...form, followUpAndLabs: fl }); }}
              className="flex-1 border border-gray-200 rounded px-2 py-1.5 text-xs" placeholder="Tests (e.g. CBC, Lipid Profile)"/>
            <button onClick={() => onChange({ ...form, followUpAndLabs: form.followUpAndLabs.filter((_, j) => j !== i) })} className="text-red-400 text-xs">✕</button>
          </div>
        ))}
      </section>

      {/* Clinical Notes */}
      <section>
        <h3 className="font-semibold text-gray-800 mb-3">Clinical Notes</h3>
        <textarea rows={4} value={form.clinicalNotes} onChange={e => onChange({ ...form, clinicalNotes: e.target.value })}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-teal-400"
          placeholder="Additional clinical observations…"/>
      </section>
    </div>
  );
}
