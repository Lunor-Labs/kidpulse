/**
 * Customers who order by WhatsApp, phone or in person often have no email.
 * Every order still needs a customer profile, and profiles are keyed by email,
 * so those customers get a stand-in address under the reserved `.invalid`
 * domain (RFC 2606): it can never be delivered, and EmailService skips it.
 */
export const NO_EMAIL_DOMAIN = 'no-email.kidpulse.invalid';

/** The stand-in address for a customer known only by phone, e.g. 0771234567. */
export function noEmailAddress(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  // 0771234567 and +94771234567 are the same person.
  const local = digits.startsWith('94') && digits.length === 11 ? `0${digits.slice(2)}` : digits;
  return `phone-${local}@${NO_EMAIL_DOMAIN}`;
}

export function isNoEmailAddress(email: string | null | undefined): boolean {
  return !!email && email.trim().toLowerCase().endsWith(`@${NO_EMAIL_DOMAIN}`);
}
