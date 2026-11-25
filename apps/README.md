# Zymore Health workspaces

The three portal workspaces can be started together from the repository root with `npm run dev:all`:

- `patient-app/` — patient home, profile onboarding, vault, sharing, privacy center, and demo ABDM sync at `http://localhost:3000`.
- `hospital-emr/` — patient check-in and UIN assignment, doctor-linked encounter records with patient search and calendar views, doctor provisioning/review, and the hospital data manager at `http://localhost:3001`.
- `doctor-portal/` — verified doctor queue, consultation form, patient-consented Google Cloud speech transcription, and record submission at `http://localhost:3002`.

The integrated MVP in `web/` remains available through `npm run dev` on port `3000`. It contains the richer existing patient and doctor dashboards, so it cannot run at the same time as `patient-app/` on that port. Use one launch mode at a time.

These workspaces share Firebase Authentication and Firestore collections. Doctor submissions are written to the patient vault schema, and the patient portal reads both canonical and legacy records. Hospital check-ins store identity in the hospital EMR first and assign a verified hospital doctor; that doctor can view the name, UIN, ABHA ID, phone, and hospital encounter notes in the doctor workspace. The hospital identity and encounter flow does not call Gemini. Hospital staff can see patient-consented shares to doctors provisioned by that hospital; prescription amendments are appended and audited. ABDM datasets and submissions remain synthetic. Speech transcription requires server-side Google Cloud configuration; it inserts editable transcript text and does not generate a prescription. OCR remains blocked when the private Supabase upload fails.

`../product-review/index.html` is a browser-only visual prototype with local synthetic data. It is not connected to the APIs or Firebase.
