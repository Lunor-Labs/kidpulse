import { cn } from '@/lib/utils';
import { formatLKR } from '@/lib/orderStatus';
import type { AdminDashboardOverview, AdminSalesPeriod } from '@/types/admin';

interface SalesSummaryProps {
  sales: AdminDashboardOverview['sales'];
  codToCollect: AdminDashboardOverview['codToCollect'];
}

const PERIODS: Array<{ key: keyof AdminDashboardOverview['sales']; label: string; vs: string }> = [
  { key: 'today', label: 'Today', vs: 'vs yesterday, same time' },
  { key: 'last7Days', label: 'Last 7 days', vs: 'vs the 7 days before' },
  { key: 'thisMonth', label: 'This month', vs: 'vs last month, same point' },
];

/** Percentage change, or null when there is nothing to compare against. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

function Change({ period }: { period: AdminSalesPeriod }) {
  const pct = percentChange(period.revenue, period.previous.revenue);
  if (pct === null) return <span className="text-brand-ink-soft">No sales before</span>;
  const tone = pct > 0 ? 'text-brand-olive' : pct < 0 ? 'text-brand-berry' : 'text-brand-ink-soft';
  const arrow = pct > 0 ? '▲' : pct < 0 ? '▼' : '';
  return (
    <span className={cn('font-semibold', tone)}>
      {arrow} {Math.abs(pct)}%
    </span>
  );
}

export function SalesSummary({ sales, codToCollect }: SalesSummaryProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {PERIODS.map(({ key, label, vs }) => {
        const period = sales[key];
        return (
          <div key={key} className="rounded-[14px] border border-brand-line bg-white p-4">
            <div className="text-[0.72rem] font-semibold uppercase tracking-widest text-brand-ink-soft">
              {label}
            </div>
            <div className="mt-2 text-2xl font-bold text-brand-indigo">{formatLKR(period.revenue)}</div>
            <div className="mt-1 text-[0.8rem] text-brand-ink-soft">
              {period.orderCount} {period.orderCount === 1 ? 'order' : 'orders'}
              {period.orderCount > 0 && <> · avg {formatLKR(period.averageOrderValue)}</>}
            </div>
            <div className="mt-2 text-[0.76rem]">
              <Change period={period} /> <span className="text-brand-ink-soft">{vs}</span>
            </div>
          </div>
        );
      })}
      <div className="rounded-[14px] border border-brand-line bg-brand-cream/40 p-4">
        <div className="text-[0.72rem] font-semibold uppercase tracking-widest text-brand-ink-soft">
          COD to collect
        </div>
        <div className="mt-2 text-2xl font-bold text-brand-ink">{formatLKR(codToCollect.amount)}</div>
        <div className="mt-1 text-[0.8rem] text-brand-ink-soft">
          {codToCollect.orderCount} cash-on-delivery {codToCollect.orderCount === 1 ? 'order' : 'orders'} not
          yet delivered
        </div>
      </div>
    </div>
  );
}
