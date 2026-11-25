# Zymore Project Specifications and Roadmap

**Document status:** Current project snapshot  
**Updated:** 21 November 2026  
**Product stage:** Investor demonstration MVP

This document separates working prototype behavior from planned integrations. “Simulated” means the application uses local fixtures or Firestore demo records and does not contact the named external service.

## 1. Product summary

Zymore is a patient-controlled health-record vault with clinician sharing, document OCR, cached plain-language health summaries, and a synthetic ABDM demonstration. The current build supports a scripted investor walkthrough. It is not a live ABDM network participant, clinical decision system, pharmacy, or diagnostic laboratory marketplace.

### Product goals

- Let patients collect and review their health information.
- Let patients grant and revoke time-limited access to verified clinicians.
- Let clinicians review shared records and add notes or reports to a patient vault.
- Demonstrate a mock ABDM-style data exchange using synthetic FHIR-shaped records.
- Demonstrate optional service requests without placing real orders.

## 2. User roles and access

| Role | Authentication | Current capabilities |
| --- | --- | --- |
| Patient | Firebase Authentication | Maintain profile, upload and review records, request simulated services, grant/revoke clinician access, view audit activity. |
| Doctor | Firebase Authentication plus a verified `doctor_profiles` record | Review active patient grants, view only granted scopes, download permitted files, add clinic notes, dictate a note in supported browsers, inspect admin-assigned synthetic ABDM datasets. |
| Staff reviewer | Firebase Authentication UID listed in server-only `DOCTOR_REVIEWER_UIDS` | Review doctor applications and access concerns, assign synthetic ABDM datasets, prepare investor demo accounts. |
| Pharmacy/lab partner | Not implemented | No partner authentication, invitation, approval, catalogue, or fulfillment workflow exists. |

There is no separate admin password. Staff sign in using Firebase Authentication; the server checks their UID against `DOCTOR_REVIEWER_UIDS`.

## 3. Current feature specifications

### Patient vault

- Patient registration continues into a profile form for name, date of birth, gender, height, weight, blood group, emergency contact name/phone, allergies, past health issues, dental history, current treatment, ABHA status, and consent settings. Emergency contact details stay in the patient profile and are not sent to Gemini or shared with doctors by default.
- Uploads support PDF, JPEG, PNG, and WebP, with a 10 MB per-file limit and 10 MB standard per-user quota. Usage is tracked in `user_profiles.storageBytesUsed` and reduced on file deletion.
- Records carry `archiveTier` and `archivedAt` metadata. `RECORD_ARCHIVE_AFTER_DAYS` defaults to 365 and older records are flagged as archive-tier in views; bytes are not yet moved to a cold storage class.
- File bytes are stored in a private Supabase Storage bucket. Metadata and health records are stored in Firestore.
- OCR extraction and lab variance code are implemented, but the feature is currently blocked in the demo environment by the unresolved Supabase Storage connection. Uploads are stored in Supabase before Gemini is called, so Gemini OCR cannot start until the upload succeeds. When enabled, extracted text stays review-needed until the patient confirms it.
- Doctor-authored records are written to the patient’s Firestore health-record collection and appear in the patient vault on its next load.
- Patients can select a preferred language from Indian and common translation language codes. Gemini summaries use that language and include it in the summary cache hash. Most fixed interface labels remain English.
- Patients can opt into simulated emergency lookup. The server stores a salted SHA-256 identifier hash, never raw input. A verified doctor must submit a reason; the route returns a limited emergency summary and writes a high-priority `EMERGENCY_PULL` audit entry. This is not UIDAI or ABDM verification.

### Clinician sharing

- Patients share by the clinician’s Zymore ID, choose data scopes, and choose a 1–168 hour access duration.
- Doctor API routes verify clinician status, grant ownership, scope, expiry, and current grant state before returning information.
- Patients can revoke an active grant. Access events and staff decisions are written to `access_audit`.
- The doctor form supports browser voice dictation into a clinical note for clinician editing. It does not generate a prescription from speech.

### AI summaries and privacy

- Gemini summaries are generated only with the patient’s AI consent.
- Summary input is hashed and saved in `ai_insights`. An unchanged clinical input reuses the saved result; new or changed clinical input can trigger a refresh.
- The dashboard first loads cached data and requests a stale/missing summary in the background.
- Summary context omits Firebase UIDs, record IDs, and full FHIR payloads. It redacts the known patient name and ABHA identifier, plus email, phone, and Aadhaar/ABHA-style patterns in text.
- OCR is a separate Gemini call that sends the uploaded document bytes. Identity text visible in an uploaded document can still be present in that OCR request.
- Gemini output is explanatory text, not diagnosis or treatment advice. Suggested actions are gated by consent and supported source records.

### ABDM and commerce demo

- Three synthetic FHIR-style datasets are served locally: cardiology, diabetes, and respiratory examples.
- Reviewers can assign datasets to verified doctors. These assignments do not grant patient-vault access.
- A simulated ABHA ID may be created for a demo profile. It is not valid on ABDM.
- Patient lab and medicine actions save demo requests in Firestore. Doctor suggestions can create simulated requests. No vendor, payment, appointment, lab, or pharmacy service is contacted.
- Demo orders collect city, six-digit pincode, and tier 1–4 and show a `request_received` status. Fulfillment remains simulated without partner connections.
- The reviewer-only seed action creates one Firebase doctor and three Firebase patient accounts with fictional records and shares those patients with the demo doctor.

## 4. System architecture

```mermaid
flowchart LR
  subgraph Browser[Browser applications]
    Patient[Patient app\nprofile, vault, sharing, services]
    Doctor[Doctor app\nshared records, notes, dictation, mock ABDM]
    Reviewer[Reviewer app\napplications, reports, demo access, seeding]
  end

  Auth[Firebase Authentication]
  API[Next.js App Router API\nBearer token verification and authorization]
  DB[(Cloud Firestore\nprofiles, records, grants, audits, summaries, demo requests)]
  Files[(Private Supabase Storage\nPDF and image bytes)]
  Gemini[Google Gemini\nconsented OCR and cached summaries]
  Mock[Local mock ABDM datasets\nsynthetic FHIR-shaped bundles]

  Patient --> Auth
  Doctor --> Auth
  Reviewer --> Auth
  Patient -->|Firebase ID token| API
  Doctor -->|Firebase ID token| API
  Reviewer -->|Firebase ID token| API
  API -->|verify token| Auth
  API --> DB
  API -->|authorized upload/download| Files
  API -->|consented OCR / anonymized summary context| Gemini
  API --> Mock
```

### Request path

1. The browser signs in through Firebase Authentication and sends a Firebase ID token to a Next.js API route.
2. `serverAuth.ts` verifies the token with Firebase Admin. Routes use the verified UID, not a client-provided user ID.
3. The route checks the relevant patient ownership, doctor verification, grant scopes/expiry, or staff UID allowlist.
4. Firebase Admin reads or writes Firestore. File routes stream through the private Supabase bucket after authorization.
5. Gemini is called only from server routes and only under the relevant patient consent gates. Results are cached in Firestore.

### Important Firestore collections

| Collection | Purpose |
| --- | --- |
| `user_profiles` | Patient demographics, health history, consent, simulated ABHA metadata. |
| `doctor_profiles` | Clinician registration data and reviewer status. |
| `health_records` | Patient notes, clinician records, OCR state, and mock ABDM imports. |
| `access_grants` | Patient-created clinician permissions, scopes, state, and expiry. |
| `abdm_demo_grants` | Reviewer-assigned synthetic dataset access for verified doctors. |
| `hospital_uin_map` | Hospital-first identity mapping for check-ins, including UIN, patient name, phone, ABHA ID/status, assigned verified doctor, visit reason, and explicit `aiProcessing: false`. |
| `mock_abdm_records` | Synthetic hospital encounter records grouped by assigned doctor and encounter date for the hospital Records search/calendar. |
| `mock_abha_registry` | Synthetic ABHA demo IDs created with explicit consent in Hospital EMR; never connected to ABDM. |
| `access_audit` | Application-written records of access, sharing, review, and demo actions. |
| `ai_insights` | Saved Gemini summary, tags, marketplace suggestions, and input hash. |
| `ai_summary_locks` | Short-lived coordination lock to reduce duplicate summary generation. |
| `demo_service_requests` | Simulated lab or medicine requests; no fulfillment. |
| `access_reports` | Patient-submitted access concerns and staff review outcomes. |

## 5. Planned features

These items are not implemented and should be presented to investors as roadmap commitments, not current functionality.

### Provider network and invitations

- Build separate pharmacy and laboratory partner onboarding dashboards.
- Collect business identity, service area, operating hours, contact details, licenses, and requested integration scope.
- Add staff review and invitation workflow. A submitted license number must not be described as verified until an authorized verification process confirms it.
- Give approved partners scoped accounts, catalogue management, service availability, pricing, order intake, and fulfillment status updates.
- Add patient consent, payment, cancellation, refund, support, and audit flows before any real transaction.

### Clinician dictation and prescription drafts

- Convert dictated speech into a structured draft with assessment, tests, medications, dosage exactly as stated, and uncertainty flags.
- Do not infer missing medicine, strength, dose, route, or duration. Ambiguous drug names must be flagged for clarification.
- Require clinician review and explicit sign-off before sharing a prescription or test request with a patient.
- Store draft, signed version, clinician identity, timestamp, and amendment history. Keep Gemini output visibly marked as a draft.

### Real ABDM/ABHA integration

- Complete applicable ABDM onboarding and obtain authorized sandbox/production credentials.
- Implement official identity, consent, health-information exchange, and FHIR profile flows; replace synthetic IDs and local fixtures.
- Add conformance tests, consent receipts, revocation handling, and auditable data exchange.
- Do not claim NHA approval or ABDM compliance before the relevant organization, product, and integration have completed required reviews.

### Fulfillment and notifications

- Replace simulated service requests with approved partner APIs and real order state management.
- Add patient notifications for clinician record additions, pending approvals, lab appointments, and medicine orders.
- Provide order tracking, cancellation, support escalation, and delivery confirmation.

### Platform readiness

- Add production threat modeling, rate limiting, abuse monitoring, retention/deletion workflows, backup/restore testing, and independent security review.
- Establish healthcare-specific privacy, consent, partner, payment, and incident-response policies for target jurisdictions.
- Add observability for Gemini cost, latency, errors, and cache hit rates.
- Complete patient-interface localization; preferred language currently affects Gemini summaries while most static UI copy stays English.
- Implement actual cold/archive storage transitions with metadata retention and a restore path.

## 6. Demo runbook

Use [INVESTOR_DEMO_GUIDE.md](../INVESTOR_DEMO_GUIDE.md) for reviewer configuration, demo account credentials, seed instructions, and the scripted walkthrough. Use only fictional records in presentations. The demo seeder resets the scripted demo passwords when run.

## 7. Environment configuration

See the repository `.env.example`. Firebase web config is used by the browser SDK. Firebase Admin credentials, `DOCTOR_REVIEWER_UIDS`, `GEMINI_API_KEY`, and Supabase S3 credentials are server-only. Never use a `NEXT_PUBLIC_` prefix for server secrets.

## 8. Key implementation locations

- Patient app: `apps/web/src/app/dashboard/page.tsx`, `apps/web/src/app/access/page.tsx`, `apps/web/src/app/onboarding/page.tsx`.
- Doctor app: `apps/web/src/app/doctor/dashboard/page.tsx`.
- Reviewer console: `apps/web/src/app/admin/`.
- Authentication: `apps/web/src/lib/serverAuth.ts`, `apps/web/src/lib/firebaseAdmin.ts`.
- Gemini: `apps/web/src/lib/gemini.ts` and `apps/web/src/app/api/dashboard/route.ts`.
- Mock ABDM data: `apps/web/src/lib/mockAbdm.ts`.
- Full route and data notes: `docs/TECHNICAL_GUIDE.md`.
