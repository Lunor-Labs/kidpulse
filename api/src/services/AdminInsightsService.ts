import { lineProfits } from '../lib/costs';
import { prisma } from '../lib/prisma';
import { AppError } from '../lib/AppError';
import { logger } from '../lib/logger';
import { ORDER_STATUSES } from './AdminOrderService';

/** Same rule as the rest of the dashboard and the sales report: never counted as sales. */
const NON_SALE_STATUSES = ['CANCELLED', 'FAILED'];

/** The shop runs on Sri Lanka time (UTC+5:30, no daylight saving). */
const COLOMBO_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const RANGE_KEYS = ['7d', '30d', '90d', '12m', 'all'] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];
export type Bucket = 'day' | 'week' | 'month';

export interface InsightsRange {
  key: RangeKey;
  from: Date;
  to: Date;
  bucket: Bucket;
  /** The stretch just before, same length; null for "all time". */
  previous: { from: Date; to: Date } | null;
}

/** Midnight in Colombo, as a UTC instant. */
export function colomboDayStart(at: Date): Date {
  const local = new Date(at.getTime() + COLOMBO_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - COLOMBO_OFFSET_MS);
}

/**
 * The date range for a preset: today plus the days before it, in Colombo time.
 * "12m" runs from the first of the month 11 months back; "all" from the first order.
 */
export function resolveRange(key: RangeKey, now: Date, firstOrderAt: Date | null): InsightsRange {
  const today = colomboDayStart(now);
  const days = (n: number) => new Date(today.getTime() - (n - 1) * DAY_MS);
  let from: Date;
  let bucket: Bucket;
  switch (key) {
    case '7d':
      from = days(7);
      bucket = 'day';
      break;
    case '30d':
      from = days(30);
      bucket = 'day';
      break;
    case '90d':
      from = days(90);
      bucket = 'week';
      break;
    case '12m': {
      const local = new Date(now.getTime() + COLOMBO_OFFSET_MS);
      from = new Date(
        Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 11, 1) - COLOMBO_OFFSET_MS,
      );
      bucket = 'month';
      break;
    }
    case 'all': {
      from = colomboDayStart(firstOrderAt ?? now);
      const spanDays = (today.getTime() - from.getTime()) / DAY_MS;
      bucket = spanDays <= 45 ? 'day' : spanDays <= 200 ? 'week' : 'month';
      break;
    }
  }
  const previous =
    key === 'all'
      ? null
      : { from: new Date(from.getTime() - (now.getTime() - from.getTime())), to: from };
  return { key, from, to: now, bucket, previous };
}

/** The Colombo-time date (YYYY-MM-DD) at which the bucket holding `at` starts. */
export function bucketKey(at: Date, bucket: Bucket): string {
  const local = new Date(at.getTime() + COLOMBO_OFFSET_MS);
  if (bucket === 'month') {
    return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, '0')}-01`;
  }
  if (bucket === 'week') {
    // Weeks start on Monday.
    const dow = (local.getUTCDay() + 6) % 7;
    local.setUTCDate(local.getUTCDate() - dow);
  }
  return local.toISOString().slice(0, 10);
}

/** Every bucket between from and to, so quiet days show as zero rather than vanishing. */
export function bucketKeys(from: Date, to: Date, bucket: Bucket): string[] {
  const keys: string[] = [];
  let cursor = new Date(from);
  const last = bucketKey(to, bucket);
  for (let guard = 0; guard < 1000; guard++) {
    const key = bucketKey(cursor, bucket);
    if (keys[keys.length - 1] !== key) keys.push(key);
    if (key === last) break;
    cursor = new Date(cursor.getTime() + DAY_MS);
  }
  return keys;
}

export interface KpiFigures {
  revenue: number;
  orders: number;
  averageOrderValue: number;
  itemsSold: number;
  newCustomers: number;
}

export interface InsightsDto {
  range: { key: RangeKey; from: string; to: string; bucket: Bucket };
  kpis: KpiFigures & { previous: KpiFigures | null };
  allTime: {
    orders: number;
    revenue: number;
    averageOrderValue: number;
    customers: number;
    firstOrderAt: string | null;
  };
  statusCounts: Array<{ status: string; count: number }>;
  series: Array<{ date: string; revenue: number; orders: number }>;
  payments: Array<{ method: string; orders: number; revenue: number }>;
  /** Website, or the channel staff added orders from. */
  channels: Array<{ channel: string; orders: number; revenue: number }>;
  categories: Array<{ categoryId: string; name: string; revenue: number; units: number }>;
  generatedAt: string;
}

export const PRODUCT_SORTS = ['revenue', 'units', 'orders', 'stock', 'name', 'profit'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export interface ProductBreakdownQuery {
  range: RangeKey;
  page?: number;
  pageSize?: number;
  sort?: ProductSort;
  dir?: 'asc' | 'desc';
  q?: string;
  categoryId?: string;
}

export interface ProductBreakdownRow {
  productId: string;
  name: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  imageUrl: string | null;
  isActive: boolean;
  stock: number;
  /** Stock at or below this counts as low. */
  lowStockAlert: number;
  units: number;
  revenue: number;
  orders: number;
  /** Lines sold with a thank-you card. */
  cardOrders: number;
  /** Share of the range's product revenue, 0-1. */
  share: number;
  /** Super admin only (removed for staff): revenue after order discounts, cost and profit. */
  netRevenue?: number;
  cost?: number;
  profit?: number | null;
  margin?: number | null;
  /** Some lines sold had no cost, so profit is unknown. */
  costMissing?: boolean;
}

export interface ProductBreakdownDto {
  range: { key: RangeKey; from: string; to: string };
  items: ProductBreakdownRow[];
  total: number;
  page: number;
  pageSize: number;
  totals: { units: number; revenue: number };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export class AdminInsightsService {
  private async firstOrderAt(): Promise<Date | null> {
    const first = await prisma.order.findFirst({
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    });
    return first?.createdAt ?? null;
  }

  async range(key: RangeKey, now = new Date()): Promise<InsightsRange> {
    return resolveRange(key, now, key === 'all' ? await this.firstOrderAt() : null);
  }

  private async kpis(from: Date, to: Date): Promise<KpiFigures> {
    const sale = { createdAt: { gte: from, lt: to }, status: { notIn: NON_SALE_STATUSES } };
    const [agg, items, newCustomers] = await Promise.all([
      prisma.order.aggregate({ where: sale, _sum: { total: true }, _count: { _all: true } }),
      prisma.orderItem.aggregate({ where: { order: sale }, _sum: { quantity: true } }),
      prisma.userProfile.count({ where: { createdAt: { gte: from, lt: to } } }),
    ]);
    const revenue = Number(agg._sum.total ?? 0);
    const orders = agg._count._all;
    return {
      revenue: round2(revenue),
      orders,
      averageOrderValue: orders ? round2(revenue / orders) : 0,
      itemsSold: items._sum.quantity ?? 0,
      newCustomers,
    };
  }

  async insights(key: RangeKey, now = new Date()): Promise<InsightsDto> {
    const start = Date.now();
    try {
      const firstOrder = await this.firstOrderAt();
      const range = resolveRange(key, now, firstOrder);
      const inRange = { createdAt: { gte: range.from, lt: range.to } };
      const sale = { ...inRange, status: { notIn: NON_SALE_STATUSES } };

      const [current, previous, allAgg, customers, statusGroups, orders, lines] = await Promise.all(
        [
          this.kpis(range.from, range.to),
          range.previous
            ? this.kpis(range.previous.from, range.previous.to)
            : Promise.resolve(null),
          prisma.order.aggregate({
            where: { status: { notIn: NON_SALE_STATUSES } },
            _sum: { total: true },
            _count: { _all: true },
          }),
          prisma.userProfile.count(),
          prisma.order.groupBy({ by: ['status'], _count: { _all: true } }),
          prisma.order.findMany({
            where: sale,
            select: { createdAt: true, total: true, paymentMethod: true, channel: true },
          }),
          prisma.orderItem.findMany({
            where: { order: sale },
            select: {
              quantity: true,
              lineTotal: true,
              product: { select: { categoryId: true, category: { select: { name: true } } } },
            },
          }),
        ],
      );

      // Revenue and order count per day/week/month.
      const series = new Map(
        bucketKeys(range.from, range.to, range.bucket).map((k) => [k, { revenue: 0, orders: 0 }]),
      );
      const payments = new Map<string, { orders: number; revenue: number }>();
      const channels = new Map<string, { orders: number; revenue: number }>();
      for (const o of orders) {
        const total = Number(o.total);
        const point = series.get(bucketKey(o.createdAt, range.bucket));
        if (point) {
          point.revenue += total;
          point.orders += 1;
        }
        const p = payments.get(o.paymentMethod) ?? { orders: 0, revenue: 0 };
        p.orders += 1;
        p.revenue += total;
        payments.set(o.paymentMethod, p);
        const c = channels.get(o.channel) ?? { orders: 0, revenue: 0 };
        c.orders += 1;
        c.revenue += total;
        channels.set(o.channel, c);
      }

      const categories = new Map<string, { name: string; revenue: number; units: number }>();
      for (const line of lines) {
        const id = line.product.categoryId;
        const c = categories.get(id) ?? { name: line.product.category.name, revenue: 0, units: 0 };
        c.revenue += Number(line.lineTotal);
        c.units += line.quantity;
        categories.set(id, c);
      }

      const counts = new Map(statusGroups.map((g) => [g.status, g._count._all]));
      const allRevenue = Number(allAgg._sum.total ?? 0);
      const allOrders = allAgg._count._all;

      logger.info({ ms: Date.now() - start, range: key }, 'Admin insights built');
      return {
        range: {
          key,
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          bucket: range.bucket,
        },
        kpis: { ...current, previous },
        allTime: {
          // Every order ever placed, whatever happened to it; revenue leaves out cancelled and failed.
          orders: [...counts.values()].reduce((a, b) => a + b, 0),
          revenue: round2(allRevenue),
          averageOrderValue: allOrders ? round2(allRevenue / allOrders) : 0,
          customers,
          firstOrderAt: firstOrder?.toISOString() ?? null,
        },
        statusCounts: ORDER_STATUSES.map((status) => ({ status, count: counts.get(status) ?? 0 })),
        series: [...series.entries()].map(([date, v]) => ({
          date,
          revenue: round2(v.revenue),
          orders: v.orders,
        })),
        payments: [...payments.entries()]
          .map(([method, v]) => ({ method, orders: v.orders, revenue: round2(v.revenue) }))
          .sort((a, b) => b.revenue - a.revenue),
        channels: [...channels.entries()]
          .map(([channel, v]) => ({ channel, orders: v.orders, revenue: round2(v.revenue) }))
          .sort((a, b) => b.revenue - a.revenue),
        categories: [...categories.entries()]
          .map(([categoryId, v]) => ({
            categoryId,
            name: v.name,
            revenue: round2(v.revenue),
            units: v.units,
          }))
          .sort((a, b) => b.revenue - a.revenue),
        generatedAt: now.toISOString(),
      };
    } catch (error) {
      logger.error({ error }, 'Failed to build admin insights');
      throw new AppError('Unable to load dashboard insights', 500);
    }
  }

  /** Every product (sold or not) with its sales in the range, for the breakdown table. */
  async productRows(
    key: RangeKey,
    now = new Date(),
  ): Promise<{ range: InsightsRange; rows: ProductBreakdownRow[] }> {
    const range = await this.range(key, now);
    const sale = {
      createdAt: { gte: range.from, lt: range.to },
      status: { notIn: NON_SALE_STATUSES },
    };
    const [products, lines] = await Promise.all([
      prisma.product.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
          stockQuantity: true,
          lowStockAlert: true,
          categoryId: true,
          category: { select: { name: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } },
        },
      }),
      prisma.orderItem.findMany({
        where: { order: sale },
        select: {
          productId: true,
          orderId: true,
          quantity: true,
          lineTotal: true,
          giftCard: true,
          unitCost: true,
          addOnCost: true,
          unitPackaging: true,
          order: { select: { subtotal: true, discountAmount: true } },
        },
      }),
    ]);

    const sales = new Map<
      string,
      {
        units: number;
        revenue: number;
        orders: Set<string>;
        cards: number;
        netRevenue: number;
        cost: number;
        costMissing: boolean;
      }
    >();
    for (const line of lines) {
      const s = sales.get(line.productId) ?? {
        units: 0,
        revenue: 0,
        orders: new Set<string>(),
        cards: 0,
        netRevenue: 0,
        cost: 0,
        costMissing: false,
      };
      const [lp] = lineProfits({
        subtotal: Number(line.order.subtotal),
        discountAmount: Number(line.order.discountAmount),
        total: 0,
        packagingCost: 0,
        courierCost: 0,
        paymentFee: 0,
        items: [
          {
            productId: line.productId,
            lineTotal: Number(line.lineTotal),
            quantity: line.quantity,
            unitCost: line.unitCost === null ? null : Number(line.unitCost),
            addOnCost: Number(line.addOnCost),
            unitPackaging: Number(line.unitPackaging),
          },
        ],
      });
      s.netRevenue += lp.revenue;
      if (lp.cost === null) s.costMissing = true;
      else s.cost += lp.cost;
      s.units += line.quantity;
      s.revenue += Number(line.lineTotal);
      s.orders.add(line.orderId);
      if (line.giftCard) s.cards += 1;
      sales.set(line.productId, s);
    }
    const totalRevenue = [...sales.values()].reduce((a, s) => a + s.revenue, 0);

    const rows = products.map((p) => {
      const s = sales.get(p.id);
      const revenue = round2(s?.revenue ?? 0);
      return {
        productId: p.id,
        name: p.name,
        slug: p.slug,
        categoryId: p.categoryId,
        categoryName: p.category.name,
        imageUrl: p.images[0]?.url ?? null,
        isActive: p.isActive,
        stock: p.stockQuantity,
        lowStockAlert: p.lowStockAlert,
        units: s?.units ?? 0,
        revenue,
        orders: s?.orders.size ?? 0,
        cardOrders: s?.cards ?? 0,
        share: totalRevenue ? revenue / totalRevenue : 0,
        ...productProfit(s),
      };
    });
    return { range, rows };
  }

  async productBreakdown(
    query: ProductBreakdownQuery,
    now = new Date(),
  ): Promise<ProductBreakdownDto> {
    try {
      const { range, rows } = await this.productRows(query.range, now);
      const page = Math.max(1, Math.floor(query.page ?? 1));
      const pageSize = Math.min(100, Math.max(5, Math.floor(query.pageSize ?? 10)));
      const filtered = filterAndSortProducts(rows, query);
      return {
        range: { key: range.key, from: range.from.toISOString(), to: range.to.toISOString() },
        items: filtered.slice((page - 1) * pageSize, page * pageSize),
        total: filtered.length,
        page,
        pageSize,
        totals: {
          units: filtered.reduce((a, r) => a + r.units, 0),
          revenue: round2(filtered.reduce((a, r) => a + r.revenue, 0)),
        },
      };
    } catch (error) {
      logger.error({ error }, 'Failed to build product breakdown');
      throw new AppError('Unable to load product breakdown', 500);
    }
  }
}

export function filterAndSortProducts(
  rows: ProductBreakdownRow[],
  query: Pick<ProductBreakdownQuery, 'q' | 'categoryId' | 'sort' | 'dir'>,
): ProductBreakdownRow[] {
  const q = query.q?.trim().toLowerCase();
  const sort = query.sort ?? 'revenue';
  const sign = (query.dir ?? (sort === 'name' ? 'asc' : 'desc')) === 'asc' ? 1 : -1;
  return rows
    .filter((r) => !q || r.name.toLowerCase().includes(q))
    .filter((r) => !query.categoryId || r.categoryId === query.categoryId)
    .sort((a, b) => {
      const diff =
        sort === 'name'
          ? a.name.localeCompare(b.name)
          : sort === 'profit'
            ? (a.profit ?? -Infinity) - (b.profit ?? -Infinity) || 0
            : a[sort] - b[sort];
      // Ties fall back to name, so pages never shuffle between requests.
      return sign * diff || a.name.localeCompare(b.name);
    });
}

/** Profit for one product's sales; unknown when any line sold had no cost. */
function productProfit(
  s: { netRevenue: number; cost: number; costMissing: boolean } | undefined,
): Pick<ProductBreakdownRow, 'netRevenue' | 'cost' | 'profit' | 'margin' | 'costMissing'> {
  if (!s) return { netRevenue: 0, cost: 0, profit: null, margin: null, costMissing: false };
  const netRevenue = round2(s.netRevenue);
  const cost = round2(s.cost);
  const profit = s.costMissing ? null : round2(netRevenue - cost);
  return {
    netRevenue,
    cost,
    profit,
    margin: profit === null || netRevenue === 0 ? null : profit / netRevenue,
    costMissing: s.costMissing,
  };
}

/** Staff never see costs or profit. */
export function withoutProfit(row: ProductBreakdownRow): ProductBreakdownRow {
  const { netRevenue: _n, cost: _c, profit: _p, margin: _m, costMissing: _x, ...rest } = row;
  return rest;
}
