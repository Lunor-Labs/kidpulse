/** KidPulse's WhatsApp number, in the form wa.me links need. */
export const WHATSAPP_NUMBER = '94722559612';

/** wa.me link for a customer's number; Sri Lankan numbers starting with 0 get the 94 code. */
export function customerWhatsappLink(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits.startsWith('0') ? `94${digits.slice(1)}` : digits}`;
}

export function whatsappLink(message?: string): string {
  const base = `https://wa.me/${WHATSAPP_NUMBER}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
