/** KidPulse's WhatsApp number, in the form wa.me links need. */
export const WHATSAPP_NUMBER = '94722559612';

export function whatsappLink(message?: string): string {
  const base = `https://wa.me/${WHATSAPP_NUMBER}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
