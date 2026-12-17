'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { costApi } from '@/lib/costApi';
import { cn } from '@/lib/utils';
import type { InsightsRangeKey } from '@/types/admin';
import { EXPENSE_CATEGORY_LABEL, type ExpenseCategory, type ProfitSummary } from '@/types/costs';
import { ProfitChart } from './ProfitChart';
import { CostCard, money, percent } from './ui';

function signed(v: number): string {
  return v < 0 ? `− ${money(-v)}` : money(v);
}

/** Revenue, every cost and the profit left, for the dashboard's date range. Super admin only. */
export function ProfitPanel({
  range,
  rangeLabel,
  token,
}: {
  range: InsightsRangeKey;
  rangeLabel: string;
  token: string | null;
}) {
  const [data, setData] = useState<ProfitSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    costApi
      .profit(range, token)
      .then((d) => {
        if (ignore) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => !ignore && setError(e.message));
    return () => {
      ignore = true;
    };
  }, [range, token]);

  if (error) {
    return (
      <CostCard title="Profit">
        <p className="text-[0.88rem] text-brand-berry">{error}</p>
      </CostCard>
    );
  }
  if (!data) {
    return (
      <CostCard title="Profit" subtitle={rangeLabel}>
        <div className="h-[300px] animate-pulse rounded-[14px] bg-brand-line/50" />
      </CostCard>
    );
  }

  const fresh = data.range.key === range;
  const statement: Array<{ label: string; value: number; strong?: boolean; sub?: string }> = [
    {
      label: 'Revenue',
      value: data.revenue,
      strong: true,
      sub: `${data.orders} orders, incl. delivery`,
    },
    { label: 'Products', value: -data.costs.items },
    ...(data.costs.addOns ? [{ label: 'Thank-you cards', value: -data.costs.addOns }] : []),
    { label: 'Product packaging', value: -data.costs.productPackaging },
    { label: 'Parcel packaging', value: -data.costs.packaging },
    { label: 'Courier', value: -data.costs.courier },
    { label: 'Payment fees', value: -data.costs.paymentFees },
    {
      label: 'Order profit',
      value: data.orderProfit,
      strong: true,
      sub: percent(data.orderMargin),
    },
    { label: 'Expenses', value: -data.expenses },
  ];
  const warnings = [
    data.productsMissingCost.count > 0 && {
      tone: 'berry',
      text: `${data.productsMissingCost.count} product${data.productsMissingCost.count === 1 ? ' has' : 's have'} no cost yet (${data.productsMissingCost.names.slice(0, 3).join(', ')}${data.productsMissingCost.count > 3 ? '…' : ''})`,
      href: '/admin/costs',
      cta: 'Add costs',
    },
    data.missingCostOrders > 0 && {
      tone: 'berry',
      text: `${data.missingCostOrders} order${data.missingCostOrders === 1 ? ' has' : 's have'} items without a cost, so profit is shown higher than it is`,
      href: '/admin/costs',
      cta: 'Fix',
    },
    data.notRecordedOrders > 0 && {
      tone: 'gold',
      text: `${data.notRecordedOrders} older order${data.notRecordedOrders === 1 ? '' : 's'} from before costs were kept`,
      href: '/admin/costs',
      cta: 'Fill in',
    },
    data.estimatedOrders > 0 && {
      tone: 'gold',
      text: `${data.estimatedOrders} order${data.estimatedOrders === 1 ? ' uses' : 's use'} estimated courier or COD fees`,
      href: '/admin/costs?tab=courier',
      cta: 'Enter actuals',
    },
  ].filter(Boolean) as Array<{ tone: 'berry' | 'gold'; text: string; href: string; cta: string }>;

  return (
    <CostCard
      title="Profit"
      subtitle={`${rangeLabel}. Only you can see this.`}
      actions={
        <div className="flex gap-2">
          <Link
            href="/admin/costs"
            className="rounded-full border border-brand-line px-3.5 py-1.5 text-[0.8rem] font-semibold text-brand-ink hover:border-brand-indigo/40"
          >
            Costs
          </Link>
          <Link
            href="/admin/expenses"
            className="rounded-full border border-brand-line px-3.5 py-1.5 text-[0.8rem] font-semibold text-brand-ink hover:border-brand-indigo/40"
          >
            Expenses
          </Link>
        </div>
      }
    >
      <div className={cn('grid gap-6 transition-opacity lg:grid-cols-12', !fresh && 'opacity-60')}>
        <div className="lg:col-span-5">
          <div
            className={cn(
              'rounded-[16px] p-5 text-white',
              data.netProfit >= 0
                ? 'bg-[linear-gradient(135deg,#1b0b80,#2f1bb0)]'
                : 'bg-[linear-gradient(135deg,#a8234f,#d12d68)]',
            )}
          >
            <div className="text-[0.78rem] font-semibold uppercase tracking-[0.08em] text-white/70">
              Net profit
            </div>
            <div className="mt-1 font-chewy text-[2.3rem] leading-none">
              {signed(data.netProfit)}
            </div>
            <div className="mt-2 text-[0.82rem] text-white/80">
              {percent(data.netMargin)} of revenue, after every cost and expense
            </div>
          </div>

          <dl className="mt-4 divide-y divide-brand-line text-[0.88rem]">
            {statement.map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-3 py-2">
                <dt
                  className={cn(
                    row.strong ? 'font-bold text-brand-ink' : 'pl-3 text-brand-ink-soft',
                  )}
                >
                  {row.label}
                  {row.sub && (
                    <span className="ml-2 text-[0.74rem] font-medium text-brand-ink-soft">
                      {row.sub}
                    </span>
                  )}
                </dt>
                <dd
                  className={cn(
                    'tabular-nums',
                    row.strong ? 'font-bold text-brand-ink' : 'text-brand-ink',
                  )}
                >
                  {signed(row.value)}
                </dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="font-bold text-brand-indigo">Net profit</dt>
              <dd className="font-bold tabular-nums text-brand-indigo">{signed(data.netProfit)}</dd>
            </div>
          </dl>
        </div>

        <div className="min-w-0 lg:col-span-7">
          <div className="mb-2 text-[0.8rem] font-semibold text-brand-ink-soft">
            Net profit over time
          </div>
          <ProfitChart series={data.series} bucket={data.range.bucket} />

          {data.expensesByCategory.length > 0 && (
            <div className="mt-4">
              <div className="mb-2 text-[0.8rem] font-semibold text-brand-ink-soft">Expenses</div>
              <ul className="flex flex-wrap gap-2">
                {data.expensesByCategory.map((e) => (
                  <li
                    key={e.category}
                    className="rounded-full bg-brand-cream/70 px-3 py-1 text-[0.78rem] text-brand-ink"
                  >
                    {EXPENSE_CATEGORY_LABEL[e.category as ExpenseCategory] ?? e.category}
                    <span className="ml-1.5 font-bold">{money(e.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {warnings.length > 0 && (
            <ul className="mt-4 space-y-2">
              {warnings.map((w) => (
                <li
                  key={w.text}
                  className={cn(
                    'flex flex-wrap items-center justify-between gap-2 rounded-[12px] px-3.5 py-2.5 text-[0.82rem]',
                    w.tone === 'berry'
                      ? 'bg-brand-berry/[0.08] text-[#9a1f4c]'
                      : 'bg-brand-gold/15 text-[#7a5800]',
                  )}
                >
                  <span>{w.text}</span>
                  <Link href={w.href} className="font-bold underline underline-offset-2">
                    {w.cta}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </CostCard>
  );
}
