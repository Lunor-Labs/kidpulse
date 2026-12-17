import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AdminDashboardAttention, AdminDashboardOverview } from '@/types/admin';
import { AttentionPanel } from '../AttentionPanel';
import { SalesSummary, percentChange } from '../SalesSummary';
import { RecentOrders } from '../RecentOrders';

const attention: AdminDashboardAttention = {
  newOrders: 3,
  bankTransfersAwaiting: 2,
  bankTransfersOverdue: 1,
  toShip: 4,
  failedPayments: 0,
};

describe('AttentionPanel', () => {
  it('links each tile to the matching filtered list', () => {
    render(<AttentionPanel attention={attention} lowStock={5} outOfStock={2} />);
    expect(screen.getByText('New COD orders').closest('a')).toHaveAttribute(
      'href',
      '/admin/orders?status=PENDING'
    );
    expect(screen.getByText('Bank transfers to confirm').closest('a')).toHaveAttribute(
      'href',
      '/admin/orders?status=PENDING_PAYMENT&paymentMethod=BANK_TRANSFER'
    );
    expect(screen.getByText('To ship').closest('a')).toHaveAttribute(
      'href',
      '/admin/orders?status=PROCESSING&needsTracking=1'
    );
    expect(screen.getByText('Low stock').closest('a')).toHaveAttribute('href', '/admin/products?stock=low');
  });

  it('flags overdue transfers and out-of-stock items', () => {
    render(<AttentionPanel attention={attention} lowStock={5} outOfStock={2} />);
    expect(screen.getByText('1 past the deadline')).toBeInTheDocument();
    expect(screen.getByText('2 out of stock')).toBeInTheDocument();
  });

  it('says all clear when nothing is waiting', () => {
    const none = { ...attention, newOrders: 0, bankTransfersAwaiting: 0, bankTransfersOverdue: 0, toShip: 0 };
    render(<AttentionPanel attention={none} lowStock={0} outOfStock={0} />);
    expect(screen.getByText(/All clear/)).toBeInTheDocument();
  });
});

describe('percentChange', () => {
  it('compares against the previous period', () => {
    expect(percentChange(1500, 1000)).toBe(50);
    expect(percentChange(500, 1000)).toBe(-50);
  });

  it('has nothing to compare against when the previous period had no sales', () => {
    expect(percentChange(1000, 0)).toBeNull();
    expect(percentChange(0, 0)).toBe(0);
  });
});

describe('SalesSummary', () => {
  const figures = (revenue: number, orderCount: number) => ({
    revenue,
    orderCount,
    averageOrderValue: orderCount ? revenue / orderCount : 0,
  });
  const sales: AdminDashboardOverview['sales'] = {
    today: { ...figures(6700, 2), previous: figures(3350, 1) },
    last7Days: { ...figures(20000, 6), previous: figures(0, 0) },
    thisMonth: { ...figures(20000, 6), previous: figures(25000, 8) },
  };

  it('shows revenue, order count and change for each period', () => {
    render(<SalesSummary sales={sales} codToCollect={{ orderCount: 3, amount: 10050 }} />);
    expect(screen.getByText('LKR 6,700')).toBeInTheDocument();
    expect(screen.getByText(/2 orders/)).toBeInTheDocument();
    expect(screen.getByText(/▲ 100%/)).toBeInTheDocument();
    expect(screen.getByText(/▼ 20%/)).toBeInTheDocument();
    expect(screen.getByText('No sales before')).toBeInTheDocument();
    expect(screen.getByText('LKR 10,050')).toBeInTheDocument();
  });
});

describe('RecentOrders', () => {
  it('links each order to its detail page and labels new COD orders', () => {
    render(
      <RecentOrders
        orders={[
          {
            id: 'o1',
            orderNumber: 'KP-10001',
            channel: 'WEBSITE',
            status: 'PENDING',
            paymentMethod: 'COD',
            paymentStatus: 'UNPAID',
            total: 3350,
            currency: 'LKR',
            customerName: 'Test Customer',
            customerEmail: 't@example.com',
            customerPhone: '0700000000',
            city: 'Talawa',
            district: 'Anuradhapura',
            itemCount: 1,
            createdAt: '2026-12-08T04:30:00.000Z',
          },
        ]}
      />
    );
    expect(screen.getByText('KP-10001').closest('a')).toHaveAttribute('href', '/admin/orders/KP-10001');
    expect(screen.getByText('New (COD)')).toBeInTheDocument();
    expect(screen.getByText('Cash on delivery')).toBeInTheDocument();
  });
});
