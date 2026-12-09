const mockCouponFindFirst = jest.fn();
const mockRedemptionFindMany = jest.fn();
const mockOrderCount = jest.fn();

jest.mock('../../lib/prisma', () => ({
  prisma: {
    coupon: { findFirst: mockCouponFindFirst },
    couponRedemption: { findMany: mockRedemptionFindMany },
    order: { count: mockOrderCount },
  },
}));

import { PromotionsService } from '../PromotionsService';
import { AppError } from '../../lib/AppError';

const coupon = {
  id: 'c1',
  code: 'EBD10',
  type: 'PERCENT',
  value: 10,
  description: null,
  isActive: true,
  expiresAt: null,
  minSubtotal: null,
  maxRedemptions: null,
  totalRedemptions: 1,
  perCustomerLimit: 1,
};

describe('PromotionsService.applyCoupon per-customer limit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCouponFindFirst.mockResolvedValue(coupon);
  });

  it('rejects a coupon the customer used on an order that still stands', async () => {
    mockRedemptionFindMany.mockResolvedValue([{ orderId: 'o1' }]);
    mockOrderCount.mockResolvedValue(1);
    await expect(new PromotionsService().applyCoupon('u1', 'ebd10', 1600)).rejects.toThrow(
      'You have already used this coupon'
    );
    expect(mockOrderCount).toHaveBeenCalledWith({
      where: { id: { in: ['o1'] }, status: { notIn: ['CANCELLED', 'FAILED'] } },
    });
  });

  it('gives the coupon back when that order was cancelled or failed', async () => {
    mockRedemptionFindMany.mockResolvedValue([{ orderId: 'o1' }]);
    mockOrderCount.mockResolvedValue(0);
    const result = await new PromotionsService().applyCoupon('u1', 'EBD10', 1600);
    expect(result.amount).toBe(160);
  });

  it('skips the per-customer check for a guest', async () => {
    const result = await new PromotionsService().applyCoupon(null, 'EBD10', 1600);
    expect(result.amount).toBe(160);
    expect(mockRedemptionFindMany).not.toHaveBeenCalled();
  });

  it('still rejects unknown coupons', async () => {
    mockCouponFindFirst.mockResolvedValue(null);
    await expect(new PromotionsService().applyCoupon('u1', 'NOPE', 1600)).rejects.toThrow(AppError);
  });
});
