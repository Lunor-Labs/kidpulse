import { isNoEmailAddress, noEmailAddress } from '../../lib/noEmail';
import { manualOrderSchema } from '../../types/adminSchemas';
import { phoneKey, resolvePlacedAt } from '../AdminManualOrderService';

const NOW = new Date('2026-12-17T08:00:00Z');

describe('no-email customers', () => {
  it('gives the same stand-in address for every way of writing a number', () => {
    expect(noEmailAddress('077 123 4567')).toBe('phone-0771234567@no-email.kidpulse.invalid');
    expect(noEmailAddress('+94 77 123 4567')).toBe(noEmailAddress('0771234567'));
    expect(isNoEmailAddress(noEmailAddress('0771234567'))).toBe(true);
    expect(isNoEmailAddress('parent@gmail.com')).toBe(false);
    expect(isNoEmailAddress(null)).toBe(false);
  });

  it('matches phone numbers on their last nine digits', () => {
    expect(phoneKey('+94 77-123 4567')).toBe('771234567');
    expect(phoneKey('0771234567')).toBe('771234567');
  });
});

describe('resolvePlacedAt', () => {
  it('defaults to now and accepts an earlier date', () => {
    expect(resolvePlacedAt(null, NOW)).toBe(NOW);
    expect(resolvePlacedAt('2026-12-10T10:00:00+05:30', NOW).toISOString()).toBe('2026-12-10T04:30:00.000Z');
  });

  it('refuses the future and more than a year back', () => {
    expect(() => resolvePlacedAt('2026-12-18T10:00:00Z', NOW)).toThrow('future');
    expect(() => resolvePlacedAt('2025-11-01T10:00:00Z', NOW)).toThrow('more than a year');
  });
});

describe('manualOrderSchema', () => {
  const base = {
    channel: 'WHATSAPP',
    customer: { fullName: 'Nimali', phone: '0771234567', email: '' },
    fulfilment: 'DELIVERY',
    address: { addressLine1: '12 Lake Rd', city: 'Kandy', district: 'Kandy' },
    items: [{ productId: 'p1', quantity: 2 }],
    paymentMethod: 'COD',
    paid: false,
    status: 'PROCESSING',
  };

  it('accepts an order without an email', () => {
    const parsed = manualOrderSchema.parse(base);
    expect(parsed.customer.email).toBeNull();
    expect(parsed.sendConfirmation).toBe(false);
    expect(parsed.discountAmount).toBe(0);
  });

  it('needs an address for delivery, but not for pickup', () => {
    expect(manualOrderSchema.safeParse({ ...base, address: null }).success).toBe(false);
    expect(manualOrderSchema.safeParse({ ...base, fulfilment: 'PICKUP', address: null }).success).toBe(true);
  });

  it('refuses contradictions', () => {
    expect(manualOrderSchema.safeParse({ ...base, paid: true, status: 'PENDING_PAYMENT' }).success).toBe(false);
    expect(manualOrderSchema.safeParse({ ...base, sendConfirmation: true }).success).toBe(false);
    expect(manualOrderSchema.safeParse({ ...base, channel: 'WEBSITE' }).success).toBe(false);
  });
});
