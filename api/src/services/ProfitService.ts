import { AppError } from '../lib/AppError';
import { orderProfit, round2 } from '../lib/costs';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import {
  AdminInsightsService,
  type RangeKey,
  bucketKey,
  bucketKeys,
} from './AdminInsightsService';
import { CostService, NON_SALE_STATUSES } from './CostService';

const COLOMBO_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The Colombo calendar date of an instant, as a Date at UTC midnight (how expenses are stored). */
export function colomboDate(at: Date): Date {
  const local = new Date(at.getTime() + COLOMBO_OFFSET_MS);
  return new Date(local.toISOString().slice(0, 10) + 'T00:00:00.000Z');
}

export interface ProfitSummaryDto {
  range: { key: RangeKey; from: string; to: string; bucket: string };
  orders: number;
  revenue: number;
  costs: {
    items: number;
    addOns: number;
    /** Each product's own packaging. */
    productPackaging: number;
    /** Parcel packaging, once per order. */
    packaging: number;
    courier: number;
    paymentFees: number;
    total: number;
  };
  orderProfit: number;
  expenses: number;
  expensesByCategory: Array<{ category: string; amount: number }>;
  netProfit: number;
  /** Net profit as a share of revenue, 0-1; null with no revenue. */
  netMargin: number | null;
  orderMargin: number | null;
  /** Orders whose courier charge or COD fee is still an estimate. */
  estimatedOrders: number;
  /** Orders with an item that has no cost: their profit is overstated. */
  missingCostOrders: number;
  /** Orders from before costs were kept, not yet filled in. */
  notRecordedOrders: number;
  productsMissingCost: { count: number; names: string[] };
  series: Array<{ key: string; revenue: number; orderProfit: number; expenses: number; netProfit: number }>;
}

export class ProfitService {
  constructor(
    private insights = new AdminInsightsService(),
    private costs = new CostService(),
  ) {}

  async summary(key: RangeKey, now = new Date()): Promise<ProfitSummaryDto> {
    try {
      const range = await this.insights.range(key, now);
      const [orders, expenses, products] = await Promise.all([
        prisma.order.findMany({
          where: { createdAt: { gte: range.from, lt: range.to }, status: { notIn: NON_SALE_STATUSES } },
          select: {
            createdAt: true,
            subtotal: true,
            discountAmount: true,
            total: true,
            packagingCost: true,
            courierCost: true,
            courierCostActual: true,
            paymentFee: true,
            paymentFeeActual: true,
            costsRecordedAt: true,
            items: {
              select: {
                productId: true,
                lineTotal: true,
                quantity: true,
                unitCost: true,
                addOnCost: true,
                unitPackaging: true,
              },
            },
          },
        }),
        prisma.expense.findMany({
          where: {
            deletedAt: null,
            spentOn: { gte: colomboDate(range.from), lte: colomboDate(range.to) },
          },
          select: { spentOn: true, category: true, amount: true },
        }),
        this.costs.listProductCosts(),
      ]);

      const keys = bucketKeys(range.from, range.to, range.bucket);
      const buckets = new Map(keys.map((k) => [k, { revenue: 0, orderProfit: 0, expenses: 0 }]));
      const costs = {
        items: 0,
        addOns: 0,
        productPackaging: 0,
        packaging: 0,
        courier: 0,
        paymentFees: 0,
        total: 0,
      };
      let revenue = 0;
      let profitSum = 0;
      let estimatedOrders = 0;
      let missingCostOrders = 0;
      let notRecordedOrders = 0;

      for (const o of orders) {
        const p = orderProfit({
          subtotal: Number(o.subtotal),
          discountAmount: Number(o.discountAmount),
          total: Number(o.total),
          packagingCost: Number(o.packagingCost),
          courierCost: Number(o.courierCost),
          paymentFee: Number(o.paymentFee),
          items: o.items.map((l) => ({
            productId: l.productId,
            lineTotal: Number(l.lineTotal),
            quantity: l.quantity,
            unitCost: l.unitCost === null ? null : Number(l.unitCost),
            addOnCost: Number(l.addOnCost),
            unitPackaging: Number(l.unitPackaging),
          })),
        });
        revenue += p.revenue;
        profitSum += p.profit;
        costs.items += p.itemCost;
        costs.addOns += p.addOnCost;
        costs.productPackaging += p.itemPackaging;
        costs.packaging += p.packagingCost;
        costs.courier += p.courierCost;
        costs.paymentFees += p.paymentFee;
        costs.total += p.totalCost;
        if (o.costsRecordedAt === null) notRecordedOrders += 1;
        else if (!o.courierCostActual || !o.paymentFeeActual) estimatedOrders += 1;
        if (p.missingCost) missingCostOrders += 1;
        const b = buckets.get(bucketKey(o.createdAt, range.bucket));
        if (b) {
          b.revenue += p.revenue;
          b.orderProfit += p.profit;
        }
      }

      const byCategory = new Map<string, number>();
      let expenseSum = 0;
      for (const e of expenses) {
        const amount = Number(e.amount);
        expenseSum += amount;
        byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + amount);
        // Stored as the Colombo date at UTC midnight; shift back to Colombo midnight.
        const b = buckets.get(bucketKey(new Date(e.spentOn.getTime() - COLOMBO_OFFSET_MS), range.bucket));
        if (b) b.expenses += amount;
      }

      const missing = products.filter(
        (p) =>
          p.costPrice === null &&
          (p.options.length === 0 || p.options.some((o) => o.isActive && o.costPrice === null)),
      );
      const orderProfitTotal = round2(profitSum);
      const netProfit = round2(profitSum - expenseSum);
      return {
        range: {
          key: range.key,
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          bucket: range.bucket,
        },
        orders: orders.length,
        revenue: round2(revenue),
        costs: {
          items: round2(costs.items),
          addOns: round2(costs.addOns),
          productPackaging: round2(costs.productPackaging),
          packaging: round2(costs.packaging),
          courier: round2(costs.courier),
          paymentFees: round2(costs.paymentFees),
          total: round2(costs.total),
        },
        orderProfit: orderProfitTotal,
        expenses: round2(expenseSum),
        expensesByCategory: [...byCategory.entries()]
          .map(([category, amount]) => ({ category, amount: round2(amount) }))
          .sort((a, b) => b.amount - a.amount),
        netProfit,
        netMargin: revenue > 0 ? netProfit / revenue : null,
        orderMargin: revenue > 0 ? orderProfitTotal / revenue : null,
        estimatedOrders,
        missingCostOrders,
        notRecordedOrders,
        productsMissingCost: { count: missing.length, names: missing.slice(0, 8).map((p) => p.name) },
        series: keys.map((k) => {
          const b = buckets.get(k)!;
          return {
            key: k,
            revenue: round2(b.revenue),
            orderProfit: round2(b.orderProfit),
            expenses: round2(b.expenses),
            netProfit: round2(b.orderProfit - b.expenses),
          };
        }),
      };
    } catch (error) {
      logger.error({ error }, 'Failed to build profit summary');
      throw new AppError('Unable to load profit', 500);
    }
  }
}
