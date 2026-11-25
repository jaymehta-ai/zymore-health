# Zymore Health product review

Open [`product-review/index.html`](../product-review/index.html) in a browser.
This self-contained clickable prototype covers the patient app, hospital EMR,
and doctor portal using synthetic browser-only data. It makes no API or database
calls; **Reset demo** restores the starting sample.

## Review journey

1. In **Patient App**, inspect the dashboard, abnormal lab values, records,
   time-limited sharing, privacy controls, and simulated doorstep ordering.
2. In **Hospital EMR**, create a patient check-in and UIN, provision a doctor,
   verify a clinician, and view synthetic ABDM record activity.
3. In **Doctor Portal**, select an encounter, review shared patient context,
   use the simulated voice-to-form example, edit the note, and submit it. The
   resulting record appears in the hospital and patient prototype views.

Upload/OCR, PIN management, KYC, ABDM exchange, external lab or pharmacy
fulfillment, credential issuance, and account erasure are concepts or simulated
flows. This review build does not change the existing MVP.

## Approval gate

The live app remains unchanged until the product owner verifies the screens,
terminology, and user flows. After approval, implement the accepted design in
the separated portal folders while preserving the current Firebase Auth,
Firestore, private Supabase Storage, and Gemini safeguards.
