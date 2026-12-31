const userProfileFindUnique = jest.fn();

jest.mock('../../lib/prisma', () => ({
  prisma: {
    userProfile: { findUnique: userProfileFindUnique },
    adminSettings: { findUnique: jest.fn().mockResolvedValue(null) },
  },
}));

import { OrderService } from '../OrderService';
import type { PromotionsService } from '../PromotionsService';
import type { CheckoutInput } from '../../types/accountSchemas';

/** Stops checkout at the coupon check and records which customer it was checked for. */
const STOP = new Error('stopped at the coupon check');
const applyToCart = jest.fn(async () => {
  throw STOP;
});
const promotions = { applyToCart } as unknown as PromotionsService;

const guestCheckout = (couponCode?: string): CheckoutInput =>
  ({
    items: [{ productId: 'roll', quantity: 1 }],
    paymentMethod: 'COD',
    couponCode,
    shippingAddress: {
      fullName: 'Guest Shopper',
      phone: '0771234567',
      email: 'Returning@Example.com',
      addressLine1: '1 Main Street',
      city: 'Colombo',
      district: 'Colombo',
    },
  }) as unknown as CheckoutInput;

// quote() loads products before applying promotions; skip straight to the coupon check.
jest.spyOn(OrderService.prototype as never, 'priceItems' as never).mockResolvedValue({ items: [], subtotal: 1200 } as never);

beforeEach(() => jest.clearAllMocks());

describe('Guest checkout with a coupon', () => {
  it('checks the coupon against the account the email already has', async () => {
    userProfileFindUnique.mockResolvedValue({ id: 'existing-account' });
    await expect(new OrderService(promotions).checkout(null, guestCheckout('WELCOME10'))).rejects.toBe(STOP);
    expect(userProfileFindUnique).toHaveBeenCalledWith({
      where: { email: 'returning@example.com' },
      select: { id: true },
    });
    expect(applyToCart).toHaveBeenCalledWith('existing-account', expect.anything(), 'WELCOME10');
  });

  it('treats a new email as a new customer', async () => {
    userProfileFindUnique.mockResolvedValue(null);
    await expect(new OrderService(promotions).checkout(null, guestCheckout('WELCOME10'))).rejects.toBe(STOP);
    expect(applyToCart).toHaveBeenCalledWith(null, expect.anything(), 'WELCOME10');
  });

  it('skips the lookup when there is no coupon', async () => {
    await expect(new OrderService(promotions).checkout(null, guestCheckout())).rejects.toBe(STOP);
    expect(userProfileFindUnique).not.toHaveBeenCalled();
  });
});
