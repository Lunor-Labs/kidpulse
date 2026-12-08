import type { AdminOrderListItemDto } from './adminOrderDto';

export interface DashboardAttentionDto {
  /** COD orders placed but not yet confirmed (status PENDING). */
  newOrders: number;
  /** Bank-transfer orders still waiting for the payment to be confirmed. */
  bankTransfersAwaiting: number;
  /** Of those, how many are past the bank-transfer deadline in settings. */
  bankTransfersOverdue: number;
  /** PROCESSING orders with no Koombiyo tracking number yet: still to pack and hand over. */
  toShip: number;
  /** Orders whose online payment failed. */
  failedPayments: number;
}

export interface SalesFigures {
  revenue: number;
  orderCount: number;
  averageOrderValue: number;
}

export interface SalesPeriodDto extends SalesFigures {
  /** Same length of time just before this period, for "vs previous" comparisons. */
  previous: SalesFigures;
}

export interface DashboardOverviewDto {
  attention: DashboardAttentionDto;
  sales: {
    today: SalesPeriodDto;
    last7Days: SalesPeriodDto;
    thisMonth: SalesPeriodDto;
  };
  /** COD orders not yet delivered: money still to be collected by the courier. */
  codToCollect: { orderCount: number; amount: number };
  recentOrders: AdminOrderListItemDto[];
  generatedAt: string;
}
