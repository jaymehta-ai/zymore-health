export function isDoctorReviewStaff(uid: string): boolean {
  const reviewerUids = (process.env.DOCTOR_REVIEWER_UIDS || '').split(',').map(s => s.trim()).filter(Boolean);
  // Fail closed when the server-side allowlist is absent or empty.
  return reviewerUids.length > 0 && reviewerUids.includes(uid);
}

