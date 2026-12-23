/** Signup date-of-birth gate. The ID verification engine remains the authority for admission.
 * This screen-level check is supplemented by an immutable server-side declaration. */
export function validIsoDate(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function signupDobResult(dob, today = new Date().toISOString().slice(0, 10)) {
  if (!validIsoDate(dob) || !validIsoDate(today)) return { eligible: false, reason: 'invalid' };
  const [year, month, day] = dob.split('-').map(Number);
  const eligibility = new Date(Date.UTC(year + 18, month - 1, day));
  // Match the existing ID-verification admission policy: entry begins on
  // the day AFTER the eighteenth birthday (UTC), not merely a claim of age.
  eligibility.setUTCDate(eligibility.getUTCDate() + 1);
  const oldest = new Date(Date.UTC(year + 120, month - 1, day));
  if (dob > today || today > oldest.toISOString().slice(0, 10))
    return { eligible: false, reason: 'invalid' };
  if (today < eligibility.toISOString().slice(0, 10))
    return { eligible: false, reason: 'underage' };
  return { eligible: true, reason: null };
}
