import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { getFirebaseAdminDb } from '@/lib/firebaseAdmin';
import { isDoctorReviewStaff } from '@/lib/adminAccess';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { user, response } = await requireUser(request);
  if (!user) return response!;
  if (!isDoctorReviewStaff(user.id)) return NextResponse.json({ error: 'Hospital staff access is required.' }, { status: 403 });

  try {
    const db = getFirebaseAdminDb();
    const hospitalId = process.env.HOSPITAL_ID || 'zymore-demo-hospital';
    const doctorsSnap = await db.collection('doctor_profiles').where('createdByHospital', '==', true).get();
    const doctors = doctorsSnap.docs.filter(doc => !doc.data().hospitalId || doc.data().hospitalId === hospitalId);
    const grantsByDoctor = await Promise.all(doctors.map(async doctor => ({
      doctor: doctor.data(),
      uid: doctor.id,
      grants: await db.collection('access_grants').where('doctor_uid', '==', doctor.id).where('status', '==', 'active').get(),
    })));
    const patients = [] as Record<string, unknown>[];
    for (const { doctor, uid: doctorUid, grants } of grantsByDoctor) {
      for (const grantDoc of grants.docs) {
        const grant = grantDoc.data();
        const expires = Date.parse(String(grant.expiresAt || ''));
        if (!Number.isFinite(expires) || expires <= Date.now() || !grant.patient_uid) continue;
        const scopes = new Set<string>(Array.isArray(grant.scopes) ? grant.scopes : []);
        const patientUid = String(grant.patient_uid);
        const profileSnap = await db.collection('user_profiles').doc(patientUid).get();
        const profile = profileSnap.data();
        if (!profile) continue;
        const item: Record<string, unknown> = {
          grantId: grantDoc.id,
          expiresAt: grant.expiresAt,
          scopes: [...scopes],
          doctorName: doctor.fullName || 'Hospital doctor',
        };
        if (scopes.has('profile')) item.profile = { displayName: profile.displayName || 'Patient', age: profile.dateOfBirth ? new Date().getUTCFullYear() - new Date(`${profile.dateOfBirth}T00:00:00.000Z`).getUTCFullYear() : null, bloodGroup: profile.bloodGroup || 'Not recorded' };
        if (scopes.has('history')) item.history = { medicalHistory: profile.medicalHistory || '', allergies: profile.allergies || '', currentTreatments: profile.currentTreatments || '' };
        if (scopes.has('records')) {
          const [canonical, legacy] = await Promise.all([
            db.collection('health_records').where('user_id', '==', patientUid).limit(100).get(),
            db.collection('health_records').where('userId', '==', patientUid).limit(100).get(),
          ]);
          const docs = new Map([...canonical.docs, ...legacy.docs].map(doc => [doc.id, doc]));
          item.records = [...docs.values()].map(doc => {
            const record = doc.data();
            return { id: doc.id, title: record.title || 'Health record', summary: record.summary || '', date: record.record_date || record.date || record.created_at || record.createdAt || '', source: record.source || '', privacyTier: record.privacyTier || 'general', clinicalForm: record.clinicalForm || null, vitalSigns: record.vitalSigns || null, hospitalAmendments: record.hospitalAmendments || [] };
          })
            .filter(record => record.privacyTier !== 'locked' && (record.privacyTier !== 'private' || scopes.has('private_records')))
            .sort((a, b) => String(b.date).localeCompare(String(a.date)))
            .slice(0, 100);
        }
        const currentGrant = await grantDoc.ref.get();
        const currentExpiry = Date.parse(String(currentGrant.data()?.expiresAt || ''));
        if (!currentGrant.exists || currentGrant.data()?.status !== 'active' || !Number.isFinite(currentExpiry) || currentExpiry <= Date.now()) continue;
        await db.collection('access_audit').add({ event: 'hospital_patient_data_viewed', patient_uid: patientUid, doctor_uid: doctorUid, doctorId: doctor.doctorId || null, grant_id: grantDoc.id, scopes: [...scopes], actor_uid: user.id, hospital_id: hospitalId, createdAt: new Date().toISOString() });
        patients.push(item);
      }
    }
    return NextResponse.json({ patients, hospitalId });
  } catch (error) {
    console.error('Hospital shared patient list failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not load patient-shared information.' }, { status: 500 });
  }
}
