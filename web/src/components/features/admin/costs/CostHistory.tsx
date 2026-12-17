'use client';

import { useEffect, useState } from 'react';
import { Pagination } from '@/components/features/admin/Pagination';
import { costApi } from '@/lib/costApi';
import { cn } from '@/lib/utils';
import type { CostHistoryItem, Paged } from '@/types/costs';
import { CostCard, dateTime } from './ui';

const GROUPS = [
  { key: '', label: 'Everything' },
  { key: 'products', label: 'Product costs' },
  { key: 'settings', label: 'Fees' },
  { key: 'orders', label: 'Orders' },
  { key: 'expenses', label: 'Expenses' },
];

const FIELD_LABEL: Record<string, string> = {
  costPrice: 'Cost',
  packagingCost: 'Packaging',
  unitPackaging: 'Packaging',
  unitCost: 'Item cost',
  addOnCost: 'Extras cost',
  courierCost: 'Courier charge',
  courierCostActual: 'Courier charge',
  paymentFee: 'Payment fee',
  paymentFeeActual: 'Payment fee',
  created: 'Added',
  updated: 'Changed',
  deleted: 'Deleted',
  fillMissing: 'Filled in',
};

function formatValue(item: CostHistoryItem, v: string | null): string {
  if (v === null) return 'not set';
  if (item.entityType === 'EXPENSE' || item.field.endsWith('Actual')) return v;
  if (item.field === 'payhereFeePercent') return `${v}%`;
  const n = Number(v);
  return Number.isFinite(n) ? `LKR ${n.toLocaleString('en-LK', { maximumFractionDigits: 2 })}` : v;
}

export function CostHistory({
  token,
  group: fixedGroup,
  product,
  onClearProduct,
  compact,
  title = 'History',
}: {
  token: string | null;
  /** Locks the list to one group, e.g. "settings". */
  group?: string;
  product?: { id: string; name: string } | null;
  onClearProduct?: () => void;
  compact?: boolean;
  title?: string;
}) {
  const [group, setGroup] = useState(fixedGroup ?? '');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<CostHistoryItem> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pageSize = compact ? 8 : 20;

  useEffect(() => {
    let ignore = false;
    costApi
      .history(
        { group: product ? 'products' : group || undefined, parentId: product?.id, page, pageSize },
        token,
      )
      .then((d) => !ignore && setData(d))
      .catch((e: Error) => !ignore && setError(e.message));
    return () => {
      ignore = true;
    };
  }, [token, group, product, page, pageSize]);

  return (
    <CostCard
      title={title}
      subtitle={
        product ? (
          <>
            Cost changes for <b className="text-brand-ink">{product.name}</b>.{' '}
            <button
              type="button"
              onClick={onClearProduct}
              className="font-semibold text-brand-indigo hover:underline"
            >
              Show everything
            </button>
          </>
        ) : compact ? undefined : (
          'Every change to a cost, fee or expense: who made it, when, and the old and new value.'
        )
      }
    >
      {!fixedGroup && !product && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {GROUPS.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => {
                setGroup(g.key);
                setPage(1);
              }}
              className={cn(
                'rounded-full border px-3.5 py-1.5 text-[0.8rem] font-semibold transition',
                group === g.key
                  ? 'border-brand-indigo bg-brand-indigo text-white'
                  : 'border-brand-line text-brand-ink-soft hover:border-brand-indigo/40',
              )}
            >
              {g.label}
            </button>
          ))}
        </div>
      )}

      {error && <p className="text-[0.88rem] text-brand-berry">{error}</p>}
      {!data && !error && (
        <div className="h-[160px] animate-pulse rounded-[14px] bg-brand-line/50" />
      )}
      {data && data.items.length === 0 && (
        <p className="py-6 text-center text-[0.88rem] text-brand-ink-soft">No changes yet.</p>
      )}

      {data && data.items.length > 0 && (
        <ol className="divide-y divide-brand-line">
          {data.items.map((item) => (
            <li key={item.id} className="py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="text-[0.88rem] font-semibold text-brand-ink">
                  {item.label}
                  <span className="ml-2 text-[0.74rem] font-medium text-brand-ink-soft">
                    {FIELD_LABEL[item.field] ?? item.field}
                  </span>
                </span>
                <span className="text-[0.74rem] text-brand-ink-soft">
                  {dateTime(item.createdAt)}
                </span>
              </div>
              {(item.oldValue !== null || item.newValue !== null) && (
                <div className="mt-1 text-[0.82rem] text-brand-ink">
                  {item.entityType === 'EXPENSE' ? (
                    <>
                      {item.oldValue && (
                        <span className="text-brand-ink-soft line-through">{item.oldValue}</span>
                      )}
                      {item.oldValue && item.newValue && <span className="mx-1.5">→</span>}
                      {item.newValue}
                    </>
                  ) : (
                    <>
                      <span className="text-brand-ink-soft">
                        {formatValue(item, item.oldValue)}
                      </span>
                      <span className="mx-1.5 text-brand-ink-soft">→</span>
                      <span className="font-semibold">{formatValue(item, item.newValue)}</span>
                    </>
                  )}
                </div>
              )}
              {item.actorEmail && (
                <div className="mt-0.5 text-[0.74rem] text-brand-ink-soft">
                  by {item.actorEmail}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {data && data.total > pageSize && (
        <Pagination
          className="mt-4"
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
          onPageChange={setPage}
          noun="changes"
        />
      )}
    </CostCard>
  );
}
