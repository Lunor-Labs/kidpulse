import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { AppError } from '../lib/AppError';
import type {
  DashboardOverviewDto,
  SalesFigures,
  SalesPeriodDto,
} from '../types/adminDashboardDto';
import { AdminOrderService } from './AdminOrderService';

/** Same rule as the Analytics sales report: these orders never count as sales. */
const NON_SALE_STATUSES = ['CANCELLED', 'FAILED'];
/** COD orders still on their way to the customer, so not yet paid. */
const COD_OPEN_STATUSES = ['PENDING', 'PROCESSING', 'SHIPPED'];
const RECENT_ORDER_COUNT = 8;

/** The shop runs on Sri Lanka time (UTC+5:30, no daylight saving): "today" starts at midnight there. */
const COLOMBO_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function colomboDayStart(at: Date): Date {
  const local = new Date(at.getTime() + COLOMBO_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - COLOMBO_OFFSET_MS);
}

function colomboMonthStart(at: Date, monthsBack = 0): Date {
  const local = new Date(at.getTime() + COLOMBO_OFFSET_MS);
  const start = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - monthsBack, 1);
  return new Date(start - COLOMBO_OFFSET_MS);
}

interface Range {
  from: Date;
  to: Date;
}

/**
 * A period from `start` up to now, and the matching stretch of the period
 * before it (same elapsed time, never running past `start`), so 10am today
 * is compared with yesterday up to 10am rather than all of yesterday.
 */
export function periodRanges(start: Date, previousStart: Date, now: Date): [Range, Range] {
  const elapsed = now.getTime() - start.getTime();
  const previousEnd = new Date(Math.min(previousStart.getTime() + elapsed, start.getTime()));
  return [
    { from: start, to: now },
    { from: previousStart, to: previousEnd },
  ];
}

export function dashboardPeriods(now: Date) {
  const today = colomboDayStart(now);
  const weekStart = new Date(today.getTime() - 6 * DAY_MS);
  return {
    today: periodRanges(today, new Date(today.getTime() - DAY_MS), now),
    last7Days: periodRanges(weekStart, new Date(weekStart.getTime() - 7 * DAY_MS), now),
    thisMonth: periodRanges(colomboMonthStart(now), colomboMonthStart(now, 1), now),
  };
}

export class AdminDashboardService {
  constructor(private orderService = new AdminOrderService()) {}

  async overview(now = new Date()): Promise<DashboardOverviewDto> {
    logger.info('Building admin dashboard overview');
    const start = Date.now();
    try {
      const periods = dashboardPeriods(now);
      const settings = await prisma.adminSettings.findUnique({
        where: { id: 'singleton' },
        select: { bankTransferDeadlineDays: true },
      });
      const deadlineDays = settings?.bankTransferDeadlineDays ?? 1;
      const overdueBefore = new Date(now.getTime() - deadlineDays * DAY_MS);
      const bankAwaiting = { status: 'PENDING_PAYMENT', paymentMethod: 'BANK_TRANSFER' };

      const [
        newOrders,
        bankTransfersAwaiting,
        bankTransfersOverdue,
        toShip,
        failedPayments,
        codOpen,
        today,
        last7Days,
        thisMonth,
        recentOrders,
      ] = await Promise.all([
        prisma.order.count({ where: { status: 'PENDING' } }),
        prisma.order.count({ where: bankAwaiting }),
        prisma.order.count({ where: { ...bankAwaiting, createdAt: { lt: overdueBefore } } }),
        prisma.order.count({ where: { status: 'PROCESSING', trackingNumber: null } }),
        prisma.order.count({ where: { status: 'FAILED' } }),
        prisma.order.aggregate({
          where: { paymentMethod: 'COD', status: { in: COD_OPEN_STATUSES } },
          _sum: { total: true },
          _count: { _all: true },
        }),
        this.salesPeriod(periods.today),
        this.salesPeriod(periods.last7Days),
        this.salesPeriod(periods.thisMonth),
        this.orderService.list({ limit: RECENT_ORDER_COUNT }),
      ]);

      logger.info({ ms: Date.now() - start }, 'Admin dashboard overview built');
      return {
        attention: {
          newOrders,
          bankTransfersAwaiting,
          bankTransfersOverdue,
          toShip,
          failedPayments,
        },
        sales: { today, last7Days, thisMonth },
        codToCollect: {
          orderCount: codOpen._count._all,
          amount: Number(codOpen._sum.total ?? 0),
        },
        recentOrders,
        generatedAt: now.toISOString(),
      };
    } catch (error) {
      logger.error({ error }, 'Failed to build admin dashboard overview');
      throw new AppError('Unable to load dashboard', 500);
    }
  }

  private async salesPeriod([current, previous]: [Range, Range]): Promise<SalesPeriodDto> {
    const [now, before] = await Promise.all([this.sales(current), this.sales(previous)]);
    return { ...now, previous: before };
  }

  private async sales({ from, to }: Range): Promise<SalesFigures> {
    const agg = await prisma.order.aggregate({
      where: { createdAt: { gte: from, lt: to }, status: { notIn: NON_SALE_STATUSES } },
      _sum: { total: true },
      _count: { _all: true },
    });
    const revenue = Number(agg._sum.total ?? 0);
    const orderCount = agg._count._all;
    return {
      revenue,
      orderCount,
      averageOrderValue: orderCount > 0 ? Math.round((revenue / orderCount) * 100) / 100 : 0,
    };
  }
}
