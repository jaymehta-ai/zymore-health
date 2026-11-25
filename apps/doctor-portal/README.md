# Doctor Portal

The doctor workspace runs on port `3002` when started with the root `npm run dev:all` command. It supports verified doctor sign-in, patient permission queues, an editable consultation form, Google Cloud Speech-to-Text dictation, and record submission through the Hospital Data Manager.

## Voice dictation

Verified doctors with an active `add_records` patient grant can record up to two minutes. The client splits audio into segments under 60 seconds because synchronous Google Speech-to-Text requests do not accept longer clips. Google Cloud Speech-to-Text transcribes the doctor's speech; then Gemini receives only that transcript as clinical input and drafts the editable form. Patient profile and prior record data are not included in the Gemini request. Fields not stated in the transcript are filled with `N/A`. The doctor must review and correct the entire draft before submitting it. Audio and transcripts are not saved automatically; the transcript is saved in the consultation only when the doctor submits.

The patient must explicitly opt in to doctor voice transcription. Configure server-only `GEMINI_API_KEY`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_SPEECH_LOCATION`, and Google service-account credentials before using dictation. Set `GOOGLE_APPLICATION_CREDENTIALS` to a key file stored outside the repository, or use `GOOGLE_CLOUD_SPEECH_CREDENTIALS_BASE64` on hosted environments. See `.env.local.example` for variable names.

The speech transcript and Gemini-drafted clinical form are not FHIR resources. The current demo record contains FHIR-shaped data only and has not been validated against a FHIR implementation guide or validator.

## Demo boundaries

Patient records, permissions, and Hospital UIN associations are stored in Firebase/Firestore. Doctor submissions create synthetic ABDM-style records in Firestore; this is not a live ABDM connection. Do not use the demo output for clinical decisions.
