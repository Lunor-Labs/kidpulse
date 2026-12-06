import { describe, expect, it } from 'vitest';
import { deliveryStepIndex, koombiyoTrackingUrl } from '../courier';

describe('koombiyoTrackingUrl', () => {
  it("builds Koombiyo's tracking page link", () => {
    expect(koombiyoTrackingUrl('62487730', '0773292001')).toBe(
      'https://koombiyodelivery.lk/Track/track_id?id=62487730&phone=0773292001'
    );
  });
});

describe('deliveryStepIndex', () => {
  it.each([
    ['Pending', 0],
    ['Collected', 0],
    ['In Transit', 1],
    ['Received at Destination', 1],
    ['Out for Delivery', 2],
    ['Delivered', 3],
  ])('maps %s to step %i', (status, step) => {
    expect(deliveryStepIndex(status)).toBe(step);
  });

  it('returns null for statuses outside the normal flow', () => {
    expect(deliveryStepIndex('Returned to Sender')).toBeNull();
    expect(deliveryStepIndex('Undelivered')).toBeNull();
  });
});
