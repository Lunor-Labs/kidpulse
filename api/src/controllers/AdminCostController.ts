import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { EXPENSE_CATEGORIES } from '../lib/costs';
import { AppError } from '../lib/AppError';
import { CostService } from '../services/CostService';
import { ExpenseService } from '../services/ExpenseService';
import { ProfitService } from '../services/ProfitService';
import { RANGE_KEYS } from '../services/AdminInsightsService';
import type {
  CostSettingsInput,
  CourierChargesInput,
  ExpenseInput,
  OrderCostsInput,
  ProductCostsInput,
} from '../types/adminSchemas';
import { csvCell } from './AdminDashboardController';

const pageSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  pageSize: z.coerce.number().int().min(5).max(100).catch(20),
});
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);
const expenseFilterSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  category: z.enum(EXPENSE_CATEGORIES).optional().catch(undefined),
  from: dateSchema,
  to: dateSchema,
});

function actor(req: Request) {
  if (!req.user) throw new AppError('Authentication required', 401);
  return req.user;
}

/** Costs, fees, courier charges, profit and expenses. Every route is super admin only. */
export class AdminCostController {
  constructor(
    private costs = new CostService(),
    private profit = new ProfitService(),
    private expenses = new ExpenseService(),
  ) {}

  private handle =
    (fn: (req: Request, res: Response) => Promise<unknown>) =>
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const data = await fn(req, res);
        if (!res.headersSent) res.json({ data });
      } catch (error) {
        next(error);
      }
    };

  settings = this.handle(() => this.costs.getSettings());
  updateSettings = this.handle((req, res) =>
    this.costs.updateSettings(actor(req), res.locals.body as CostSettingsInput),
  );

  productCosts = this.handle(() => this.costs.listProductCosts());
  updateProductCosts = this.handle(async (req, res) => ({
    changed: await this.costs.updateProductCosts(actor(req), res.locals.body as ProductCostsInput),
  }));

  history = this.handle(async (req) => {
    const { page, pageSize } = pageSchema.parse(req.query);
    const group = typeof req.query.group === 'string' ? req.query.group : undefined;
    const parentId =
      typeof req.query.parentId === 'string' ? req.query.parentId.slice(0, 64) : undefined;
    return this.costs.history({ group, parentId, page, pageSize });
  });

  orderCosts = this.handle((req) => this.costs.orderCosts(String(req.params.orderNumber)));
  updateOrderCosts = this.handle((req, res) =>
    this.costs.updateOrderCosts(
      actor(req),
      String(req.params.orderNumber),
      res.locals.body as OrderCostsInput,
    ),
  );

  courierCharges = this.handle(async (req) => {
    const { page, pageSize } = pageSchema.parse(req.query);
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 40) : undefined;
    return this.costs.pendingCourierCharges({ page, pageSize, q });
  });
  saveCourierCharges = this.handle(async (req, res) => ({
    saved: await this.costs.saveCourierCharges(actor(req), res.locals.body as CourierChargesInput),
  }));

  missing = this.handle(() => this.costs.missingSummary());
  fillMissing = this.handle((req) => this.costs.fillMissing(actor(req)));

  profitSummary = this.handle((req) =>
    this.profit.summary(z.enum(RANGE_KEYS).catch('30d').parse(req.query.range)),
  );

  listExpenses = this.handle(async (req) => {
    const { page, pageSize } = pageSchema.parse(req.query);
    return this.expenses.list({ page, pageSize, ...expenseFilterSchema.parse(req.query) });
  });
  createExpense = this.handle(async (req, res) => {
    const data = await this.expenses.create(actor(req), res.locals.body as ExpenseInput);
    res.status(201).json({ data });
  });
  updateExpense = this.handle((req, res) =>
    this.expenses.update(actor(req), String(req.params.id), res.locals.body as ExpenseInput),
  );
  removeExpense = this.handle(async (req, res) => {
    await this.expenses.remove(actor(req), String(req.params.id));
    res.status(204).end();
  });

  expensesCsv = this.handle(async (req, res) => {
    const rows = await this.expenses.all(expenseFilterSchema.parse(req.query));
    const lines = [['Date', 'Category', 'Description', 'Amount (LKR)', 'Added by'].join(',')];
    for (const r of rows) {
      lines.push(
        [r.spentOn, r.category, r.description, r.amount.toFixed(2), r.createdBy]
          .map(csvCell)
          .join(','),
      );
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="kidpulse-expenses.csv"');
    res.send(lines.join('\r\n') + '\r\n');
  });
}
