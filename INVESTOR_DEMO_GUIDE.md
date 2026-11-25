# Zymore investor demo guide

This guide prepares a repeatable walkthrough using fictional people and synthetic records. It does not connect to ABDM, book real laboratory appointments, or order real medicines. The UI labels ABDM status and service requests as simulated.

## How credentials work

- Firebase Authentication creates and checks sign-in accounts. The app never stores passwords in Firestore.
- The Next.js server verifies Firebase ID tokens before protected API actions.
- Firebase Admin service-account values and `DOCTOR_REVIEWER_UIDS` are server-side environment settings. Never use a `NEXT_PUBLIC_` prefix for them.
- The demo seed action resets the four demo passwords below each time it runs, so the printed credentials remain valid for the walkthrough.

## One-time setup

1. Configure Firebase Authentication with Email/Password and configure Firestore using the project README.
2. Create a reviewer account in Firebase Authentication. Copy its Firebase UID into `DOCTOR_REVIEWER_UIDS` in the server environment (or local `.env.local`), then restart the app.
3. Sign in as that reviewer and open `/admin/abdm`.
4. Choose **Seed / refresh demo**. This creates or refreshes one doctor and three patient accounts, profiles, fictional histories, synthetic records, patient-to-doctor access grants, and all three ABDM demo assignments.

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Doctor | `demo.doctor@example.com` | `DemoDoctor!2026` |
| Patient: oncology | `demo.patient.cancer@example.com` | `DemoPatient!2026` |
| Patient: diabetes and kidney health | `demo.patient.diabetes@example.com` | `DemoPatient!2026` |
| Patient: cardiac history | `demo.patient.cardiac@example.com` | `DemoPatient!2026` |

The seed screen displays these credentials after each successful run. Use `/doctor/login` for the doctor and `/login` for patients. Demo patient accounts are already shared with the demo doctor, so the doctor dashboard lists all three. The fictional seed profiles opt into AI summaries and include the hospital-amendment scope for the scripted walkthrough. Each patient can review and revoke their own share at `/access`.

## Suggested investor walkthrough

1. Sign in as the demo doctor at `/doctor/login`. Show the three shared synthetic patient histories and open the oncology patient.
2. The patient record triggers a demo-only blood-work prompt. Add a sample note and choose **Request demo lab booking**; the app records a simulated request and explicitly confirms that no real appointment was booked.
3. Open the other synthetic records and show the doctor workspace’s assigned ABDM-style datasets. The data is synthetic FHIR-shaped content served by the local mock adapter.
4. Sign in as a patient to show the patient-controlled share and revocation page.
5. Return to `/admin/abdm` to show reviewer-only assignment controls. The seed action can restore the scripted investor scenario.
6. In a patient account, open **Order health services** to submit a one-click demo home blood collection or medicine delivery request. In profile settings, **Create simulated ABHA** generates a clearly labeled demo ID.
7. To show the hospital workflow, sign into the Hospital EMR portal with a Firebase account whose UID is in `DOCTOR_REVIEWER_UIDS`, then open **Patient Check-In**. Choose **Create a simulated ABHA ID for this demo** and confirm patient consent. The generated `ZYMORE-DEMO-ABHA-...` ID is stored in Firestore's `mock_abha_registry` and linked to the Hospital UIN; it is synthetic and never sent to ABDM.
8. For the shared-care workflow, share the patient’s records with a hospital-provisioned doctor. Select **Allow linked hospital staff to amend prescriptions** to enable amendments. The doctor sees the saved patient-approved Gemini summary and submits required vitals with the consultation; the patient vault and Hospital EMR shared-records view then show the report. Hospital staff can print it or append a reasoned, audited prescription amendment while the grant remains active.

## Demo boundaries

The profiles include simulated ABHA labels only. They are not registered with ABDM, and their identifiers are not valid ABHA numbers. The hospital check-in flow can create an additional synthetic ABHA demo ID after recording consent; it does not create a real patient account or contact ABDM. The doctor and patients are real Firebase Authentication test accounts, but all medical histories and records are fictional. Lab and medicine requests are stored as demo requests only; no external service is contacted and no fulfillment occurs. Never use these accounts or records for care decisions.

Doctor-added prescriptions and reports are saved in the patient health-record schema and appear in the patient's vault the next time it loads. The patient dashboard summary is keyed to the health input hash: unchanged data reuses the saved Gemini result; changed consented profile or record input triggers a refresh. A doctor can see the saved summary only when AI explanations are enabled and the patient has shared history or records. Hospital staff see shared source records, not Gemini summaries. Hospital access follows active grants to hospital-provisioned doctors, and prescription amendments require their own selected patient permission.

Medicine prompts use the same simulated request mechanism as lab prompts when shared notes mention medication or prescriptions. In the current scripted dataset the main automatic prompt is the oncology blood-work recommendation.

## Investor roadmap: not implemented yet

Present these as planned work, not live capabilities:

- **Live ABDM and ABHA integration:** the current mock server and demo ABHA IDs are local simulations. Production integration needs ABDM onboarding, approved credentials, consent flows, and conformance work.
- **Gemini-structured prescriptions:** the doctor has browser voice dictation into a note field, but Gemini structuring, prescription drafting, and prescription delivery are not implemented. A future version will create a reviewable draft from dictation and require the doctor to approve every medicine, dose, and test before sharing it.
- **Provider network:** real pharmacy and lab accounts, partner invitations, NHA approval checks, service listings, payment, fulfilment, and status tracking are not implemented. Current shop/lab buttons save simulated requests only.
- **Clinical suggestion engine:** the app does not independently decide that a patient needs a test or medicine. Any future suggestions must be based on clinician-authored plans and patient choice, with a clinician review step and no automatic prescribing.
- **Automatic patient notifications:** new clinician records appear in the patient vault on its next load; push notifications and live updates are not implemented.

The doctor note form includes browser voice dictation. It inserts the transcript into the note field for the doctor to edit. It does not turn speech into a prescription or use Gemini to invent medication/test details.
