'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { AttentionPanel } from '@/components/features/admin/dashboard/AttentionPanel';
import {
  BarList,
  ColumnChart,
  Sparkline,
  lkr,
  lkrCompact,
} from '@/components/features/admin/dashboard/charts';
import { ProfitPanel } from '@/components/features/admin/costs/ProfitPanel';
import { ProductBreakdown } from '@/components/features/admin/dashboard/ProductBreakdown';
import { RecentOrders } from '@/components/features/admin/dashboard/RecentOrders';
import { percentChange } from '@/components/features/admin/dashboard/SalesSummary';
import { adminApi } from '@/lib/adminApi';
import { ORDER_CHANNEL_LABEL, ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL } from '@/lib/orderStatus';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import type {
  AdminDashboardInsights,
  AdminDashboardOverview,
  AdminDashboardStats,
  InsightsRangeKey,
} from '@/types/admin';

const RANGES: Array<{ key: InsightsRangeKey; short: string; label: string; vs: string }> = [
  { key: '7d', short: '7D', label: 'Last 7 days', vs: 'vs the 7 days before' },
  { key: '30d', short: '30D', label: 'Last 30 days', vs: 'vs the 30 days before' },
  { key: '90d', short: '90D', label: 'Last 90 days', vs: 'vs the 90 days before' },
  { key: '12m', short: '12M', label: 'Last 12 months', vs: 'vs the 12 months before' },
  { key: 'all', short: 'All', label: 'All time', vs: '' },
];

const QUICK_ACTIONS = [
  { href: '/admin/orders', label: 'All orders' },
  { href: '/admin/products/new', label: 'New product' },
  { href: '/admin/coupons/new', label: 'New coupon' },
  { href: '/admin/customers', label: 'Customers' },
  { href: '/admin/analytics', label: 'Reports' },
  { href: '/admin/settings', label: 'Settings' },
];

/* ---------- building blocks ---------- */

function Panel({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'min-w-0 rounded-[20px] border border-brand-line bg-white p-5 shadow-[0_1px_2px_rgba(28,21,48,0.04),0_12px_32px_-18px_rgba(27,11,128,0.18)] sm:p-6',
        className,
      )}
    >
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-chewy text-[1.3rem] leading-tight text-brand-indigo">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[0.82rem] text-brand-ink-soft">{subtitle}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

function Delta({
  current,
  previous,
  onDark,
}: {
  current: number;
  previous: number | undefined;
  onDark?: boolean;
}) {
  if (previous === undefined) return null;
  const pct = percentChange(current, previous);
  if (pct === null) {
    return (
      <span className={cn('text-[0.76rem]', onDark ? 'text-white/70' : 'text-brand-ink-soft')}>
        New this period
      </span>
    );
  }
  const up = pct > 0;
  const down = pct < 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.74rem] font-bold',
        onDark
          ? 'bg-white/15 text-white'
          : up
            ? 'bg-brand-olive/15 text-[#5a7a10]'
            : down
              ? 'bg-brand-berry/10 text-brand-berry-deep'
              : 'bg-brand-line text-brand-ink-soft',
      )}
    >
      <span aria-hidden>{up ? '▲' : down ? '▼' : '•'}</span>
      {Math.abs(pct)}%<span className="sr-only">{up ? 'up' : down ? 'down' : 'no change'}</span>
    </span>
  );
}

function StatTile({
  label,
  value,
  current,
  previous,
  vs,
  spark,
}: {
  label: string;
  value: string;
  current: number;
  previous?: number;
  vs: string;
  spark?: number[];
}) {
  return (
    <div className="flex flex-col rounded-[18px] border border-brand-line bg-white p-4 shadow-[0_1px_2px_rgba(28,21,48,0.04)]">
      <div className="text-[0.7rem] font-semibold uppercase tracking-widest text-brand-ink-soft">
        {label}
      </div>
      <div className="mt-1.5 text-[1.65rem] font-bold leading-tight text-brand-ink">{value}</div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.74rem] text-brand-ink-soft">
        <Delta current={current} previous={previous} />
        {previous !== undefined && <span>{vs}</span>}
      </div>
      {spark && <Sparkline values={spark} className="mt-auto pt-2 text-brand-indigo/70" />}
    </div>
  );
}

function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[18px] bg-brand-line/60', className)} />;
}

function sinceLabel(iso: string | null): string {
  if (!iso) return 'No orders yet';
  return `Since ${new Date(iso).toLocaleDateString('en-LK', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/* ---------- page ---------- */

export function AdminDashboardClient() {
  const token = useAuthStore((s) => s.accessToken);
  const hydrated = useAuthStore((s) => s.hydrated);
  const isSuperAdmin = useAuthStore((s) => s.user?.role === 'super_admin');
  const [range, setRange] = useState<InsightsRangeKey>('30d');
  const [metric, setMetric] = useState<'revenue' | 'orders'>('revenue');
  const [overview, setOverview] = useState<AdminDashboardOverview | null>(null);
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [insights, setInsights] = useState<AdminDashboardInsights | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let ignore = false;
    adminApi
      .dashboardOverview(token)
      .then((data) => !ignore && setOverview(data))
      .catch((err: Error) => !ignore && setError(err.message));
    adminApi
      .dashboard(token)
      .then((data) => !ignore && setStats(data))
      .catch(() => undefined);
    return () => {
      ignore = true;
    };
  }, [token, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    let ignore = false;
    adminApi
      .dashboardInsights(range, token)
      .then((data) => !ignore && setInsights(data))
      .catch((err: Error) => !ignore && setError(err.message));
    return () => {
      ignore = true;
    };
  }, [range, token, hydrated]);

  const r = RANGES.find((x) => x.key === range)!;
  // Figures for the range on screen; stale ones stay dimmed while the next range loads.
  const fresh = insights?.range.key === range;
  const k = insights?.kpis;
  const prev = k?.previous ?? undefined;
  const series = insights?.series ?? [];
  const bucket = insights?.range.bucket ?? 'day';
  const statusTotal = insights?.statusCounts.reduce((a, s) => a + s.count, 0) ?? 0;
  const paymentRevenue = insights?.payments.reduce((a, p) => a + p.revenue, 0) ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-brand-sky-deep">
            KidPulse admin
          </p>
          <h1 className="mt-1 font-chewy text-[2.1rem] leading-none text-brand-indigo">
            Dashboard
          </h1>
          <p className="mt-1.5 text-[0.84rem] text-brand-ink-soft">
            Sri Lanka time. Revenue counts order totals, leaving out cancelled and failed orders.
            {insights && (
              <>
                {' '}
                Updated{' '}
                {new Date(insights.generatedAt).toLocaleTimeString('en-LK', {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
                .
              </>
            )}
          </p>
        </div>
        <div
          role="radiogroup"
          aria-label="Date range"
          className="flex rounded-full border border-brand-line bg-white p-1 shadow-[0_1px_2px_rgba(28,21,48,0.05)]"
        >
          {RANGES.map((x) => (
            <button
              key={x.key}
              type="button"
              role="radio"
              aria-checked={range === x.key}
              title={x.label}
              onClick={() => setRange(x.key)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-[0.8rem] font-bold transition-colors',
                range === x.key
                  ? 'bg-brand-indigo text-white shadow-sm'
                  : 'text-brand-ink-soft hover:text-brand-indigo',
              )}
            >
              {x.short}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="rounded-[12px] border border-brand-berry/30 bg-brand-berry/5 px-4 py-2 text-[0.85rem] text-brand-berry">
          {error}
        </p>
      )}

      {/* Hero + KPI tiles */}
      {k ? (
        <div
          className={cn('grid gap-4 transition-opacity lg:grid-cols-12', !fresh && 'opacity-60')}
        >
          <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-brand-indigo via-brand-indigo to-brand-indigo-deep p-6 text-white shadow-[0_24px_48px_-24px_rgba(19,8,96,0.7)] lg:col-span-5">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-sky/25 blur-3xl"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-24 left-10 h-48 w-48 rounded-full bg-brand-gold/20 blur-3xl"
            />
            <div className="relative">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-white/70">
                  Revenue · {r.label}
                </span>
                <Delta current={k.revenue} previous={prev?.revenue} onDark />
              </div>
              <div className="mt-3 text-[3rem] font-bold leading-none tracking-tight sm:text-[3.4rem]">
                <span className="mr-2 align-top text-[1.1rem] font-semibold text-white/70">
                  LKR
                </span>
                {Math.round(k.revenue).toLocaleString('en-LK')}
              </div>
              {prev && (
                <p className="mt-2 text-[0.8rem] text-white/70">
                  {lkr(prev.revenue)} {r.vs.replace('vs ', 'in ')}
                </p>
              )}
              <Sparkline
                values={series.map((p) => p.revenue)}
                className="mt-4 h-14 text-brand-sky"
              />
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-4 text-[0.8rem]">
                <div>
                  <div className="text-white/60">Orders</div>
                  <div className="text-[1.05rem] font-bold">{k.orders.toLocaleString('en-LK')}</div>
                </div>
                <div>
                  <div className="text-white/60">Cash on delivery to collect</div>
                  <div className="text-[1.05rem] font-bold">
                    {overview ? lkr(overview.codToCollect.amount) : '…'}
                    {overview && overview.codToCollect.orderCount > 0 && (
                      <span className="ml-1 text-[0.76rem] font-semibold text-white/60">
                        ({overview.codToCollect.orderCount})
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:col-span-7">
            <StatTile
              label="Orders"
              value={k.orders.toLocaleString('en-LK')}
              current={k.orders}
              previous={prev?.orders}
              vs={r.vs}
              spark={series.map((p) => p.orders)}
            />
            <StatTile
              label="Average order"
              value={lkr(k.averageOrderValue)}
              current={k.averageOrderValue}
              previous={prev?.averageOrderValue}
              vs={r.vs}
              spark={series.map((p) => (p.orders ? p.revenue / p.orders : 0))}
            />
            <StatTile
              label="Items sold"
              value={k.itemsSold.toLocaleString('en-LK')}
              current={k.itemsSold}
              previous={prev?.itemsSold}
              vs={r.vs}
            />
            <StatTile
              label="New customers"
              value={k.newCustomers.toLocaleString('en-LK')}
              current={k.newCustomers}
              previous={prev?.newCustomers}
              vs={r.vs}
            />
          </div>
        </div>
      ) : (
        !error && (
          <div className="grid gap-4 lg:grid-cols-12">
            <Skeleton className="h-[300px] lg:col-span-5" />
            <div className="grid grid-cols-2 gap-4 lg:col-span-7">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[142px]" />
              ))}
            </div>
          </div>
        )
      )}

      {/* All-time strip */}
      {insights && (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-brand-line bg-brand-line sm:grid-cols-4">
          {[
            {
              label: 'Orders placed',
              value: insights.allTime.orders.toLocaleString('en-LK'),
              note: 'Every status',
            },
            {
              label: 'Revenue',
              value: lkr(insights.allTime.revenue),
              note: 'Excl. cancelled & failed',
            },
            {
              label: 'Customers',
              value: insights.allTime.customers.toLocaleString('en-LK'),
              note: 'Accounts created',
            },
            {
              label: 'Average order',
              value: lkr(insights.allTime.averageOrderValue),
              note: 'All completed sales',
            },
          ].map((s) => (
            <div key={s.label} className="bg-brand-cream/60 px-5 py-4">
              <div className="text-[0.68rem] font-semibold uppercase tracking-widest text-brand-ink-soft">
                All time · {s.label}
              </div>
              <div className="mt-1 text-[1.35rem] font-bold text-brand-indigo">{s.value}</div>
              <div className="text-[0.74rem] text-brand-ink-soft">
                {s.label === 'Orders placed' ? sinceLabel(insights.allTime.firstOrderAt) : s.note}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Needs attention */}
      <Panel
        title="Needs attention"
        subtitle="Orders and stock waiting on you. Click a tile to open the list."
      >
        {overview ? (
          <AttentionPanel
            attention={overview.attention}
            lowStock={stats?.lowStock ?? null}
            outOfStock={stats?.outOfStock ?? null}
          />
        ) : (
          !error && <Skeleton className="h-[110px]" />
        )}
      </Panel>

      {/* Trend + status */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel
          className="lg:col-span-8"
          title={metric === 'revenue' ? 'Revenue over time' : 'Orders over time'}
          subtitle={`${r.label}, by ${bucket}. Hover a column for details.`}
          actions={
            <div className="flex rounded-full bg-brand-cream/70 p-1">
              {(['revenue', 'orders'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetric(m)}
                  aria-pressed={metric === m}
                  className={cn(
                    'rounded-full px-3 py-1 text-[0.76rem] font-bold capitalize transition-colors',
                    metric === m ? 'bg-white text-brand-indigo shadow-sm' : 'text-brand-ink-soft',
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          }
        >
          {insights ? (
            <div className={cn('transition-opacity', !fresh && 'opacity-50')}>
              <ColumnChart
                points={series.map((p) => ({
                  ...p,
                  value: metric === 'revenue' ? p.revenue : p.orders,
                }))}
                bucket={bucket}
                format={metric === 'revenue' ? lkr : (v) => `${v} orders`}
                axisFormat={metric === 'revenue' ? lkrCompact : (v) => String(v)}
                emptyText="No sales in this period yet"
                height={370}
              />
            </div>
          ) : (
            <Skeleton className="h-[260px]" />
          )}
        </Panel>

        <Panel
          className="lg:col-span-4"
          title="Orders by status"
          subtitle="Every order ever placed. Click to open."
        >
          {insights ? (
            <>
              <div className="mb-2 flex items-baseline gap-2 px-2">
                <span className="text-[1.6rem] font-bold text-brand-ink">
                  {statusTotal.toLocaleString('en-LK')}
                </span>
                <span className="text-[0.8rem] text-brand-ink-soft">orders in total</span>
              </div>
              <BarList
                emptyText="No orders yet"
                rows={insights.statusCounts.map((s) => ({
                  key: s.status,
                  label: ORDER_STATUS_LABEL[s.status] ?? s.status,
                  value: s.count,
                  valueLabel: s.count.toLocaleString('en-LK'),
                  sub: statusTotal ? `${Math.round((s.count / statusTotal) * 100)}%` : undefined,
                  href: `/admin/orders?status=${s.status}`,
                }))}
              />
            </>
          ) : (
            <Skeleton className="h-[300px]" />
          )}
        </Panel>
      </div>

      {/* Payments, channels, categories */}
      <div
        className={cn(
          'grid gap-6 transition-opacity md:grid-cols-2 xl:grid-cols-3',
          !fresh && insights && 'opacity-60',
        )}
      >
        <Panel title="Payment methods" subtitle={`${r.label}. Revenue and share of sales.`}>
          {insights ? (
            <BarList
              emptyText="No sales in this period"
              rows={insights.payments.map((p) => ({
                key: p.method,
                label: PAYMENT_METHOD_LABEL[p.method] ?? p.method,
                value: p.revenue,
                valueLabel: lkr(p.revenue),
                sub: `${p.orders} ${p.orders === 1 ? 'order' : 'orders'} · ${
                  paymentRevenue ? Math.round((p.revenue / paymentRevenue) * 100) : 0
                }%`,
              }))}
            />
          ) : (
            <Skeleton className="h-[180px]" />
          )}
        </Panel>
        <Panel title="Sales channels" subtitle={`${r.label}. Website, and orders added by staff.`}>
          {insights ? (
            <BarList
              emptyText="No sales in this period"
              rows={(insights.channels ?? []).map((c) => ({
                key: c.channel,
                label: ORDER_CHANNEL_LABEL[c.channel] ?? c.channel,
                value: c.revenue,
                valueLabel: lkr(c.revenue),
                sub: `${c.orders} ${c.orders === 1 ? 'order' : 'orders'}`,
                href: `/admin/orders?channel=${c.channel}`,
              }))}
            />
          ) : (
            <Skeleton className="h-[180px]" />
          )}
        </Panel>
        <Panel title="Sales by category" subtitle={`${r.label}. Item revenue, before delivery.`}>
          {insights ? (
            <BarList
              emptyText="No sales in this period"
              rows={insights.categories.map((c) => ({
                key: c.categoryId,
                label: c.name,
                value: c.revenue,
                valueLabel: lkr(c.revenue),
                sub: `${c.units} ${c.units === 1 ? 'item' : 'items'}`,
              }))}
            />
          ) : (
            <Skeleton className="h-[180px]" />
          )}
        </Panel>
      </div>

      {/* Profit: super admin only */}
      {hydrated && isSuperAdmin && <ProfitPanel range={range} rangeLabel={r.label} token={token} />}

      {/* Products */}
      <Panel
        title="Product breakdown"
        subtitle={`${r.label}. Every product, including ones that have not sold. Click a column to sort.`}
      >
        <ProductBreakdown
          range={range}
          token={token}
          hydrated={hydrated}
          showProfit={hydrated && isSuperAdmin}
        />
      </Panel>

      {/* Recent orders + quick actions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel
          className="lg:col-span-8"
          title="Recent orders"
          actions={
            <Link
              href="/admin/orders"
              className="text-[0.84rem] font-semibold text-brand-indigo hover:underline"
            >
              View all →
            </Link>
          }
        >
          {overview ? (
            <RecentOrders orders={overview.recentOrders} />
          ) : (
            !error && <Skeleton className="h-[240px]" />
          )}
        </Panel>
        <Panel className="lg:col-span-4" title="Quick actions">
          <div className="grid grid-cols-2 gap-2">
            {QUICK_ACTIONS.map((a, i) => (
              <Link
                key={a.href}
                href={a.href}
                className={cn(
                  'rounded-[12px] px-3 py-2.5 text-center text-[0.84rem] font-semibold transition-colors',
                  i === 0
                    ? 'bg-brand-indigo text-white hover:bg-brand-indigo-deep'
                    : 'border border-brand-line bg-white text-brand-ink hover:border-brand-indigo/40 hover:bg-brand-cream/50',
                )}
              >
                {a.label}
              </Link>
            ))}
          </div>
          {stats && (
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-brand-line pt-4 text-center">
              {[
                { label: 'Products', value: stats.activeProducts },
                { label: 'Categories', value: stats.activeCategories },
                { label: 'Reviews', value: stats.totalReviews },
              ].map((s) => (
                <div key={s.label}>
                  <div className="text-[1.15rem] font-bold text-brand-indigo">{s.value}</div>
                  <div className="text-[0.72rem] text-brand-ink-soft">{s.label}</div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
