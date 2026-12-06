/** Koombiyo's public tracking page for a parcel (id = waybill number, phone = receiver's phone). */
export function koombiyoTrackingUrl(trackingNumber: string, phone: string): string {
  const params = new URLSearchParams({ id: trackingNumber.trim(), phone: phone.trim() });
  return `https://koombiyodelivery.lk/Track/track_id?${params.toString()}`;
}

export const DELIVERY_STEPS = [
  'Collected',
  'Received at Destination',
  'Out for Delivery',
  'Delivered',
] as const;

/**
 * Index into DELIVERY_STEPS for a Koombiyo status text, or null when the
 * status is not part of the normal flow (e.g. returned, rescheduled).
 */
export function deliveryStepIndex(status: string): number | null {
  const s = status.trim().toLowerCase();
  if (s.startsWith('delivered')) return 3;
  if (s.includes('out for delivery')) return 2;
  if (['received', 'in transit', 'dispatched'].some((k) => s.includes(k))) return 1;
  if (['collected', 'picked up', 'pending'].some((k) => s.includes(k))) return 0;
  return null;
}
