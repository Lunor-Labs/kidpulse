import { Prisma } from '@prisma/client';

const productFindMany = jest.fn();
const stageOptionFindMany = jest.fn();
const settingsFindUnique = jest.fn();

jest.mock('../../lib/prisma', () => ({
  prisma: {
    product: { findMany: productFindMany },
    variantStageOption: { findMany: stageOptionFindMany },
    adminSettings: { findUnique: settingsFindUnique },
  },
}));

import { OrderService } from '../OrderService';
import type { PromotionsService } from '../PromotionsService';

const kit = {
  id: 'kit',
  name: 'DIY 3D Character Painting Kit',
  price: new Prisma.Decimal(800),
  variants: [],
  images: [],
  categoryId: 'paint',
  sku: 'KIT',
  stockQuantity: 50,
  lowStockAlert: 2,
  shippingCost: null,
};
const pack = (id: string, price: number) => ({
  id,
  stockQuantity: 0,
  label: id,
  priceOverride: new Prisma.Decimal(price),
  costPrice: null,
  packagingCost: null,
  stage: { productId: 'kit', stageOrder: 0 },
});
const lion = {
  id: 'lion',
  stockQuantity: 100,
  label: 'Lion',
  priceOverride: null,
  costPrice: null,
  packagingCost: null,
  stage: { productId: 'kit', stageOrder: 1 },
};

/** Promotions with an optional flat coupon, and no automatic discounts. */
function promotions(coupon = 0): PromotionsService {
  return {
    applyToCart: jest.fn(async (_user: unknown, lines: Array<{ lineTotal: number }>) => {
      const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
      return {
        lines: [],
        subtotal,
        autoDiscountAmount: 0,
        quantityDiscountAmount: 0,
        spendThresholdDiscountAmount: 0,
        couponDiscountAmount: coupon,
        totalDiscount: coupon,
        coupon: null,
        spendThreshold: null,
      };
    }),
  } as unknown as PromotionsService;
}

const packLine = (packId: string, characters: number, quantity = 1) => ({
  productId: 'kit',
  stage1OptionId: packId,
  stageSelections: [{ optionId: 'lion', quantity: characters }],
  quantity,
});

beforeEach(() => {
  jest.clearAllMocks();
  productFindMany.mockResolvedValue([kit]);
  stageOptionFindMany.mockResolvedValue([pack('one', 800), pack('five', 3000), pack('ten', 5800), lion]);
  settingsFindUnique.mockResolvedValue({
    defaultShippingCost: new Prisma.Decimal(350),
    freeShippingThreshold: new Prisma.Decimal(5000),
  });
});

describe('OrderService.quote: free delivery from Rs. 5,000', () => {
  it('charges delivery under the threshold', async () => {
    const q = await new OrderService(promotions()).quote(null, [packLine('one', 1)]);
    expect(q.shippingAmount).toBe(350);
    expect(q.total).toBe(1150);
  });

  it('is free for a single pack priced over the threshold', async () => {
    const q = await new OrderService(promotions()).quote(null, [packLine('ten', 10)]);
    expect(q.pricing.subtotal).toBe(5800);
    expect(q.shippingAmount).toBe(0);
    expect(q.total).toBe(5800);
  });

  it('is free at exactly the threshold, across several lines', async () => {
    const q = await new OrderService(promotions()).quote(null, [packLine('five', 5), packLine('one', 1, 2), packLine('one', 1, 1)]);
    expect(q.pricing.subtotal).toBe(5400);
    expect(q.shippingAmount).toBe(0);

    stageOptionFindMany.mockResolvedValue([pack('five', 3000), pack('one', 1000), lion]);
    const exact = await new OrderService(promotions()).quote(null, [packLine('five', 5), packLine('one', 1, 2)]);
    expect(exact.pricing.subtotal).toBe(5000);
    expect(exact.shippingAmount).toBe(0);
  });

  it('charges delivery again when a coupon takes the total under the threshold', async () => {
    const q = await new OrderService(promotions(1000)).quote(null, [packLine('ten', 10)]);
    expect(q.subtotalAfterDiscount).toBe(4800);
    expect(q.shippingAmount).toBe(350);
    expect(q.total).toBe(5150);
  });

  it('follows the threshold set in Settings', async () => {
    settingsFindUnique.mockResolvedValue({ defaultShippingCost: 400, freeShippingThreshold: 6000 });
    const q = await new OrderService(promotions()).quote(null, [packLine('ten', 10)]);
    expect(q.shippingAmount).toBe(400);
    expect(q.freeShippingThreshold).toBe(6000);
  });
});
