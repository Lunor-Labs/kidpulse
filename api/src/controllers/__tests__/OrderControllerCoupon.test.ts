import type { NextFunction, Request, Response } from 'express';
import { OrderController } from '../OrderController';
import type { OrderService } from '../../services/OrderService';
import type { PromotionsService } from '../../services/PromotionsService';

const accountIdForEmail = jest.fn();
const applyCoupon = jest.fn();
const controller = new OrderController(
  { accountIdForEmail } as unknown as OrderService,
  { applyCoupon } as unknown as PromotionsService
);

function call(body: object, user?: { id: string }) {
  const res = { locals: { body }, json: jest.fn() } as unknown as Response;
  const next = jest.fn() as NextFunction;
  return controller.validateCoupon({ user } as Request, res, next).then(() => ({ res, next }));
}

beforeEach(() => {
  jest.clearAllMocks();
  applyCoupon.mockResolvedValue({ code: 'WELCOME10', type: 'PERCENT', amount: 100, description: null });
});

describe('Apply coupon: which customer it is checked for', () => {
  it("checks a guest's coupon against the account their email has", async () => {
    accountIdForEmail.mockResolvedValue('existing-account');
    await call({ code: 'WELCOME10', subtotal: 1000, email: 'returning@example.com' });
    expect(accountIdForEmail).toHaveBeenCalledWith('returning@example.com');
    expect(applyCoupon).toHaveBeenCalledWith('existing-account', 'WELCOME10', 1000);
  });

  it('passes the refusal back when that account already used it', async () => {
    accountIdForEmail.mockResolvedValue('existing-account');
    const used = new Error('You have already used this coupon');
    applyCoupon.mockRejectedValue(used);
    const { next } = await call({ code: 'WELCOME10', subtotal: 1000, email: 'returning@example.com' });
    expect(next).toHaveBeenCalledWith(used);
  });

  it('uses the logged-in customer and ignores any email sent', async () => {
    await call({ code: 'WELCOME10', subtotal: 1000, email: 'someone@else.com' }, { id: 'me' });
    expect(accountIdForEmail).not.toHaveBeenCalled();
    expect(applyCoupon).toHaveBeenCalledWith('me', 'WELCOME10', 1000);
  });

  it('treats a guest with no email as a new customer', async () => {
    await call({ code: 'WELCOME10', subtotal: 1000 });
    expect(applyCoupon).toHaveBeenCalledWith(null, 'WELCOME10', 1000);
  });
});
