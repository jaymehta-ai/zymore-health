# Patient Portal

Runnable patient-facing portal at `http://localhost:3000`. It uses the shared Firebase Authentication and Firestore project with the hospital and doctor portals.

The dashboard loads patient records written with either the current `user_id` field or legacy `userId` field. It reads the saved Gemini summary and refreshes it only when consented health information or summary language changes; the server redacts direct identifiers before sending summary context to Gemini and stores a hash-keyed cache in `ai_insights`.

Doctor-authored records and audited hospital prescription amendments appear in the patient's dashboard and vault. Configure Firebase Admin and the server-only `GEMINI_API_KEY` in this app's `.env.local` for summaries.
