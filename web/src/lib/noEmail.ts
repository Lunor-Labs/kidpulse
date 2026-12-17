/**
 * Customers who order by WhatsApp, phone or in person may have no email. The
 * API stores a stand-in address under a reserved domain for them (see
 * api/src/lib/noEmail.ts); screens show "No email" instead.
 */
const NO_EMAIL_DOMAIN = '@no-email.kidpulse.invalid';

export function isNoEmailAddress(email: string | null | undefined): boolean {
  return !!email && email.trim().toLowerCase().endsWith(NO_EMAIL_DOMAIN);
}

/** The email to show, or "No email" for a stand-in address. */
export function displayEmail(email: string | null | undefined): string {
  return !email || isNoEmailAddress(email) ? 'No email' : email;
}
