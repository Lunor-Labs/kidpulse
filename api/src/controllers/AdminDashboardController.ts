import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/AppError';
import { AdminDashboardService } from '../services/AdminDashboardService';
import {
  AdminInsightsService,
  PRODUCT_SORTS,
  RANGE_KEYS,
  filterAndSortProducts,
  withoutProfit,
} from '../services/AdminInsightsService';

const rangeSchema = z.enum(RANGE_KEYS).catch('30d');

const productQuerySchema = z.object({
  range: rangeSchema,
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  pageSize: z.coerce.number().int().min(5).max(100).catch(10),
  sort: z.enum(PRODUCT_SORTS).optional().catch(undefined),
  dir: z.enum(['asc', 'desc']).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  categoryId: z.string().trim().max(64).optional().catch(undefined),
});

/** A cell for a spreadsheet: quoted when needed, and never read as a formula. */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export class AdminDashboardController {
  constructor(
    private dashboardService = new AdminDashboardService(),
    private insightsService = new AdminInsightsService(),
  ) {}

  overview = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.dashboardService.overview();
      res.json({ data });
    } catch (error) {
      next(error);
    }
  };

  /** KPIs, all-time totals, status counts and chart data for one date range. */
  insights = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.insightsService.insights(rangeSchema.parse(req.query.range));
      res.json({ data });
    } catch (error) {
      next(error);
    }
  };

  /** One page of the product breakdown table. */
  products = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = productQuerySchema.parse(req.query);
      const superAdmin = req.user?.role === 'super_admin';
      if (!superAdmin && query.sort === 'profit') query.sort = 'revenue';
      const data = await this.insightsService.productBreakdown(query);
      res.json({ data: superAdmin ? data : { ...data, items: data.items.map(withoutProfit) } });
    } catch (error) {
      next(error);
    }
  };

  /** The whole product breakdown (same filters and sort, no paging) as CSV. */
  productsCsv = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = productQuerySchema.parse(req.query);
      const superAdmin = req.user?.role === 'super_admin';
      if (!superAdmin && query.sort === 'profit') query.sort = 'revenue';
      const { range, rows } = await this.insightsService.productRows(query.range);
      const sorted = filterAndSortProducts(rows, query);
      const header = [
        'Product',
        'Category',
        'Units sold',
        'Revenue (LKR)',
        'Orders',
        'With thank-you card',
        'Share of revenue (%)',
        'Stock',
        'Active',
        ...(superAdmin ? ['Revenue after discounts (LKR)', 'Cost (LKR)', 'Profit (LKR)', 'Margin (%)'] : []),
      ];
      const lines = [header.map(csvCell).join(',')];
      for (const r of sorted) {
        lines.push(
          [
            r.name,
            r.categoryName,
            r.units,
            r.revenue.toFixed(2),
            r.orders,
            r.cardOrders,
            (r.share * 100).toFixed(1),
            r.stock,
            r.isActive ? 'yes' : 'no',
            ...(superAdmin
              ? [
                  (r.netRevenue ?? 0).toFixed(2),
                  (r.cost ?? 0).toFixed(2),
                  r.profit == null ? (r.costMissing ? 'cost missing' : '') : r.profit.toFixed(2),
                  r.margin == null ? '' : (r.margin * 100).toFixed(1),
                ]
              : []),
          ]
            .map(csvCell)
            .join(','),
        );
      }
      const day = (d: Date) => d.toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="kidpulse-products-${day(range.from)}-to-${day(range.to)}.csv"`,
      );
      res.send(lines.join('\r\n') + '\r\n');
    } catch (error) {
      next(error instanceof z.ZodError ? new AppError('Invalid query', 400) : error);
    }
  };
}
