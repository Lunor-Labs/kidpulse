import {
  type CostSettings,
  lineAddOnCost,
  lineProfits,
  orderCostSnapshot,
  orderProfit,
  paymentFeeFor,
  resolveUnitCost,
  resolveUnitPackaging,
} from '../costs';
import { colomboDate } from '../../services/ProfitService';
import { expenseSchema, orderCostsSchema, productCostsSchema } from '../../types/adminSchemas';

const settings: CostSettings = {
  payhereFeePercent: 3,
  codFee: 100,
  courierCost: 400,
  packagingCost: 60,
  giftCardCost: 15,
};

describe('resolveUnitCost', () => {
  it('uses the most specific cost that is set', () => {
    expect(resolveUnitCost({ pack: 1200, variant: 900, product: 800 })).toBe(1200);
    expect(resolveUnitCost({ pack: null, variant: 900, product: 800 })).toBe(900);
    expect(resolveUnitCost({ variant: null, product: 800 })).toBe(800);
  });

  it('keeps a cost of 0 rather than falling through', () => {
    expect(resolveUnitCost({ variant: 0, product: 800 })).toBe(0);
  });

  it('is null when nothing is set', () => {
    expect(resolveUnitCost({ pack: null, variant: null, product: null })).toBeNull();
  });
});

describe('fees', () => {
  it('charges the PayHere rate on the total, known exactly', () => {
    expect(paymentFeeFor('PAYHERE', 4150, settings)).toEqual({ fee: 124.5, actual: true });
  });

  it('starts COD at the default fee, as an estimate', () => {
    expect(paymentFeeFor('COD', 4150, settings)).toEqual({ fee: 100, actual: false });
  });

  it('charges nothing for bank transfer or cash', () => {
    expect(paymentFeeFor('BANK_TRANSFER', 4150, settings)).toEqual({ fee: 0, actual: true });
    expect(paymentFeeFor('CASH', 4150, settings)).toEqual({ fee: 0, actual: true });
  });

  it('needs no courier for a pickup order', () => {
    const at = new Date('2026-12-17T08:00:00Z');
    expect(orderCostSnapshot({ paymentMethod: 'CASH', total: 1000, isPickup: true }, settings, at)).toEqual({
      costsRecordedAt: at,
      packagingCost: 60,
      courierCost: 0,
      courierCostActual: true,
      paymentFee: 0,
      paymentFeeActual: true,
    });
  });

  it('adds one card cost per gift', () => {
    expect(lineAddOnCost(true, 25, settings)).toBe(375);
    expect(lineAddOnCost(false, 25, settings)).toBe(0);
  });
});

describe('profit', () => {
  // 2 Sea Life kits at 2,000 (cost 900), LKR 200 coupon, 350 delivery, PayHere.
  const order = {
    subtotal: 4000,
    discountAmount: 200,
    total: 4150,
    packagingCost: 60,
    courierCost: 400,
    paymentFee: 124.5,
    items: [{ productId: 'sea', lineTotal: 4000, quantity: 2, unitCost: 900, addOnCost: 0, unitPackaging: 0 }],
  };

  it('takes every cost off what the customer paid', () => {
    expect(orderProfit(order)).toEqual({
      revenue: 4150,
      itemCost: 1800,
      addOnCost: 0,
      itemPackaging: 0,
      packagingCost: 60,
      courierCost: 400,
      paymentFee: 124.5,
      totalCost: 2384.5,
      profit: 1765.5,
      missingCost: false,
    });
  });

  it('shares the discount across lines by value', () => {
    const lines = lineProfits({
      ...order,
      subtotal: 4000,
      discountAmount: 400,
      items: [
        { productId: 'a', lineTotal: 3000, quantity: 1, unitCost: 1000, addOnCost: 0, unitPackaging: 0 },
        { productId: 'b', lineTotal: 1000, quantity: 1, unitCost: 500, addOnCost: 50, unitPackaging: 0 },
      ],
    });
    expect(lines).toEqual([
      { productId: 'a', revenue: 2700, cost: 1000, profit: 1700 },
      { productId: 'b', revenue: 900, cost: 550, profit: 350 },
    ]);
  });

  it('flags a line without a cost instead of guessing', () => {
    const missing = {
      ...order,
      items: [{ productId: 'sea', lineTotal: 4000, quantity: 2, unitCost: null, addOnCost: 0, unitPackaging: 0 }],
    };
    expect(orderProfit(missing).missingCost).toBe(true);
    expect(lineProfits(missing)[0]).toEqual({ productId: 'sea', revenue: 3800, cost: null, profit: null });
  });
});

describe('product packaging', () => {
  it('uses the most specific packaging, none set is 0', () => {
    expect(resolveUnitPackaging({ pack: 40, variant: 30, product: 20 })).toBe(40);
    expect(resolveUnitPackaging({ variant: null, product: 20 })).toBe(20);
    expect(resolveUnitPackaging({})).toBe(0);
  });

  it('counts packaging per unit in line and order profit', () => {
    const order = {
      subtotal: 4000,
      discountAmount: 0,
      total: 4000,
      packagingCost: 60,
      courierCost: 0,
      paymentFee: 0,
      items: [{ productId: 'sea', lineTotal: 4000, quantity: 2, unitCost: 900, addOnCost: 0, unitPackaging: 75 }],
    };
    expect(lineProfits(order)[0]).toEqual({ productId: 'sea', revenue: 4000, cost: 1950, profit: 2050 });
    const p = orderProfit(order);
    expect(p.itemPackaging).toBe(150);
    expect(p.totalCost).toBe(1800 + 150 + 60);
    expect(p.profit).toBe(4000 - 2010);
  });
});

describe('colomboDate', () => {
  it('uses the Sri Lanka calendar day', () => {
    // 20:00 UTC on the 16th is 01:30 on the 17th in Colombo.
    expect(colomboDate(new Date('2026-12-16T20:00:00Z')).toISOString()).toBe('2026-12-17T00:00:00.000Z');
  });
});

describe('cost schemas', () => {
  it('accepts clearing a cost but not a negative one', () => {
    expect(productCostsSchema.safeParse({ changes: [{ type: 'PRODUCT', id: 'p1', value: null }] }).success).toBe(true);
    expect(productCostsSchema.safeParse({ changes: [{ type: 'PRODUCT', id: 'p1', field: 'packagingCost', value: -1 }] }).success).toBe(false);
    expect(orderCostsSchema.safeParse({ courierCost: -5 }).success).toBe(false);
  });

  it('needs a known category, a date and a positive amount for an expense', () => {
    const ok = { spentOn: '2026-12-01', category: 'ADS', description: 'Facebook ads', amount: 5000 };
    expect(expenseSchema.safeParse(ok).success).toBe(true);
    expect(expenseSchema.safeParse({ ...ok, category: 'MATERIALS' }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...ok, amount: 0 }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...ok, spentOn: '1/12/2026' }).success).toBe(false);
  });
});
