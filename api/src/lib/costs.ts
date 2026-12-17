/**
 * Cost and profit rules. Costs are copied onto each order when it is placed, so a
 * later change to a product's cost or a fee setting never alters past profit.
 */

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface CostSettings {
  payhereFeePercent: number;
  codFee: number;
  courierCost: number;
  packagingCost: number;
  giftCardCost: number;
}

/** The most specific cost wins: pack, then option, then product. Null when none is set. */
export function resolveUnitCost(costs: {
  pack?: number | null;
  variant?: number | null;
  product?: number | null;
}): number | null {
  return costs.pack ?? costs.variant ?? costs.product ?? null;
}

/** Packaging for one unit, most specific first; none set is 0. */
export function resolveUnitPackaging(costs: {
  pack?: number | null;
  variant?: number | null;
  product?: number | null;
}): number {
  return costs.pack ?? costs.variant ?? costs.product ?? 0;
}

/** One printed thank-you card per gift on the line. */
export function lineAddOnCost(hasGiftCard: boolean, quantity: number, s: CostSettings): number {
  return hasGiftCard ? round2(s.giftCardCost * quantity) : 0;
}

/**
 * What taking the payment costs. PayHere's fee is known exactly from its rate; a COD
 * fee is an estimate until the courier's statement gives the actual one.
 */
export function paymentFeeFor(
  paymentMethod: string,
  total: number,
  s: CostSettings
): { fee: number; actual: boolean } {
  if (paymentMethod === 'PAYHERE') return { fee: round2((total * s.payhereFeePercent) / 100), actual: true };
  if (paymentMethod === 'COD') return { fee: s.codFee, actual: false };
  return { fee: 0, actual: true };
}

/** Orders collected in person need no courier. */
export function courierCostFor(isPickup: boolean, s: CostSettings): { cost: number; actual: boolean } {
  return isPickup ? { cost: 0, actual: true } : { cost: s.courierCost, actual: false };
}

/** The order-level costs copied onto a new order. */
export function orderCostSnapshot(
  order: { paymentMethod: string; total: number; isPickup: boolean },
  s: CostSettings,
  now = new Date()
) {
  const payment = paymentFeeFor(order.paymentMethod, order.total, s);
  const courier = courierCostFor(order.isPickup, s);
  return {
    costsRecordedAt: now,
    packagingCost: s.packagingCost,
    courierCost: courier.cost,
    courierCostActual: courier.actual,
    paymentFee: payment.fee,
    paymentFeeActual: payment.actual,
  };
}

export interface ProfitLine {
  productId: string;
  lineTotal: number;
  quantity: number;
  unitCost: number | null;
  addOnCost: number;
  /** Packaging for one unit. */
  unitPackaging: number;
}

export interface ProfitOrder {
  subtotal: number;
  discountAmount: number;
  total: number;
  packagingCost: number;
  courierCost: number;
  paymentFee: number;
  items: ProfitLine[];
}

export interface LineProfit {
  productId: string;
  /** What the customer paid for the line after its share of the order discount. */
  revenue: number;
  /** Null when the line has no cost. */
  cost: number | null;
  profit: number | null;
}

/** Each line's share of the order discount goes by its value, so line profit is fair. */
export function lineProfits(order: ProfitOrder): LineProfit[] {
  const discountRate = order.subtotal > 0 ? Math.min(1, order.discountAmount / order.subtotal) : 0;
  return order.items.map((line) => {
    const revenue = round2(line.lineTotal * (1 - discountRate));
    const cost =
      line.unitCost === null
        ? null
        : round2((line.unitCost + line.unitPackaging) * line.quantity + line.addOnCost);
    return {
      productId: line.productId,
      revenue,
      cost,
      profit: cost === null ? null : round2(revenue - cost),
    };
  });
}

export interface OrderProfit {
  revenue: number;
  itemCost: number;
  addOnCost: number;
  /** Each product's own packaging. */
  itemPackaging: number;
  /** The parcel: outer box, bubble wrap, tape. */
  packagingCost: number;
  courierCost: number;
  paymentFee: number;
  totalCost: number;
  /** Revenue minus every cost; lines without a cost count as 0, see missingCost. */
  profit: number;
  /** True when a line has no cost, so profit is higher than it really is. */
  missingCost: boolean;
}

export function orderProfit(order: ProfitOrder): OrderProfit {
  const itemCost = round2(order.items.reduce((a, l) => a + (l.unitCost ?? 0) * l.quantity, 0));
  const addOnCost = round2(order.items.reduce((a, l) => a + l.addOnCost, 0));
  const itemPackaging = round2(order.items.reduce((a, l) => a + l.unitPackaging * l.quantity, 0));
  const totalCost = round2(
    itemCost + addOnCost + itemPackaging + order.packagingCost + order.courierCost + order.paymentFee
  );
  return {
    revenue: order.total,
    itemCost,
    addOnCost,
    itemPackaging,
    packagingCost: order.packagingCost,
    courierCost: order.courierCost,
    paymentFee: order.paymentFee,
    totalCost,
    profit: round2(order.total - totalCost),
    missingCost: order.items.some((l) => l.unitCost === null),
  };
}

export const EXPENSE_CATEGORIES = [
  'ADS',
  'SALARIES',
  'RENT',
  'UTILITIES',
  'SOFTWARE',
  'EQUIPMENT',
  'OTHER',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
