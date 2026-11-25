# Hospital EMR demo portal

This is a runnable hospital staff demo portal. It uses Firebase Authentication and the shared Firestore project. Staff access is checked server-side against the `DOCTOR_REVIEWER_UIDS` allowlist.

## Current demo workflow

- Sign in with an email/password account created in Firebase Authentication and listed in `DOCTOR_REVIEWER_UIDS`.
- Check in a patient to generate an internal Hospital UIN.
- Record an ABHA ID the patient already has, create a clearly labeled synthetic demo ID with the patient's consent, or skip this step.
- Assign the check-in to a verified doctor linked to this hospital. The hospital EMR stores the patient's name, phone, UIN, ABHA value/status, and visit reason first; the assigned doctor sees those identifiers in their doctor workspace. This hospital-only identity flow does not call Gemini.
- Synthetic IDs are stored in the `mock_abha_registry` Firestore collection and linked to the check-in. They are not valid ABHA IDs and are not sent to ABDM.
- Register a doctor account and manage check-in records in this portal.
- Open **Records** to search patients by name or identifier, or select a doctor. The doctor page lists assigned patients and encounter records; selecting a calendar date filters to encounters recorded that day. Hospital staff can add encounter notes after entering required vitals.
- Open **Shared Records** to view patient data shared with an active hospital-linked doctor grant. Access is limited by the patient's grant scopes and expiry.
- Print a shared prescription. Saving a hospital amendment additionally requires the patient to select **Allow linked hospital staff to amend prescriptions**; amendments are appended to the original doctor record, require a reason, and create an access-audit event.

The portal does not issue real ABHA IDs, connect to ABDM, or display Gemini summaries. Hospital records are stored in Firestore's mock hospital collections and are not used as Gemini input. Doctor consultations require blood pressure, temperature, oxygen saturation, pulse, and respiratory rate. Separately, the doctor workspace can show the patient's cached summary after opening a patient-consented profile, if the patient opted into AI explanations.

Run locally from this directory with `npm run dev` (port 3001). Configure the Firebase settings and server-side reviewer UID allowlist first.
