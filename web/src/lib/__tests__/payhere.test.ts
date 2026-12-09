import { describe, expect, it } from 'vitest';
import { canPayOnline } from '../payhere';

const unpaid = {
  paymentMethod: 'PAYHERE',
  paymentStatus: 'UNPAID',
  status: 'PENDING_PAYMENT',
  paymentAttempts: 1,
};

describe('canPayOnline', () => {
  it('allows paying an unpaid card order', () => {
    expect(canPayOnline(unpaid)).toBe(true);
    expect(canPayOnline({ ...unpaid, status: 'FAILED' })).toBe(true);
  });

  it('hides Pay now once paid, for other payment methods, or after 3 attempts', () => {
    expect(canPayOnline({ ...unpaid, paymentStatus: 'PAID' })).toBe(false);
    expect(canPayOnline({ ...unpaid, paymentMethod: 'COD' })).toBe(false);
    expect(canPayOnline({ ...unpaid, paymentAttempts: 3 })).toBe(false);
  });

  it('hides Pay now on a cancelled order', () => {
    expect(canPayOnline({ ...unpaid, status: 'CANCELLED' })).toBe(false);
  });
});
