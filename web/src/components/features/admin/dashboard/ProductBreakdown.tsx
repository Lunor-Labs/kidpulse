'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Pagination } from '@/components/features/admin/Pagination';
import { adminApi } from '@/lib/adminApi';
import { cn } from '@/lib/utils';
import type {
  AdminCategory,
  AdminProductBreakdown,
  InsightsRangeKey,
  ProductBreakdownSort,
} from '@/types/admin';
import { lkr } from './charts';

interface ProductBreakdownProps {
  range: InsightsRangeKey;
  token: string | null;
  hydrated: boolean;
  /** Profit column, for the super admin. */
  showProfit?: boolean;
}

const COLUMNS: Array<{ key: ProductBreakdownSort; label: string; align?: 'right' }> = [
  { key: 'name', label: 'Product' },
  { key: 'units', label: 'Units sold', align: 'right' },
  { key: 'orders', label: 'Orders', align: 'right' },
  { key: 'revenue', label: 'Revenue', align: 'right' },
];

function StockCell({ stock, alert, active }: { stock: number; alert: number; active: boolean }) {
  const tone =
    stock <= 0
      ? { label: 'Out', cls: 'bg-brand-berry/12 text-brand-berry-deep' }
      : stock <= alert
        ? { label: 'Low', cls: 'bg-brand-gold/25 text-brand-ink' }
        : null;
  return (
    <div className="flex items-center justify-end gap-1.5">
      {!active && (
        <span className="rounded-full bg-brand-line px-2 py-[1px] text-[0.68rem] font-semibold text-brand-ink-soft">
          Hidden
        </span>
      )}
      {tone && (
        <span className={cn('rounded-full px-2 py-[1px] text-[0.68rem] font-semibold', tone.cls)}>
          {tone.label}
        </span>
      )}
      <span className="tabular-nums font-semibold text-brand-ink">{stock}</span>
    </div>
  );
}

export function ProductBreakdown({ range, token, hydrated, showProfit }: ProductBreakdownProps) {
  const colCount = showProfit ? 7 : 6;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sort, setSort] = useState<ProductBreakdownSort>('revenue');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [data, setData] = useState<AdminProductBreakdown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!hydrated) return;
    adminApi
      .listCategories(token)
      .then(setCategories)
      .catch(() => undefined);
  }, [token, hydrated]);

  const query = {
    range,
    sort,
    dir,
    q: debouncedQ || undefined,
    categoryId: categoryId || undefined,
  };

  useEffect(() => {
    if (!hydrated) return;
    let ignore = false;
    adminApi
      .dashboardProducts(
        {
          range,
          page,
          pageSize,
          sort,
          dir,
          q: debouncedQ || undefined,
          categoryId: categoryId || undefined,
        },
        token,
      )
      .then((d) => {
        if (!ignore) {
          setData(d);
          setError(null);
        }
      })
      .catch((err: Error) => !ignore && setError(err.message));
    return () => {
      ignore = true;
    };
  }, [range, page, pageSize, sort, dir, debouncedQ, categoryId, token, hydrated]);

  // A new range or filter starts again from page 1.
  const [lastKey, setLastKey] = useState(`${range}|${debouncedQ}|${categoryId}`);
  const key = `${range}|${debouncedQ}|${categoryId}`;
  if (key !== lastKey) {
    setLastKey(key);
    setPage(1);
  }

  const sortBy = (col: ProductBreakdownSort) => {
    if (col === sort) setDir(dir === 'asc' ? 'desc' : 'asc');
    else {
      setSort(col);
      setDir(col === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const download = async () => {
    setDownloading(true);
    try {
      await adminApi.dashboardProductsCsv(query, token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  const header = (col: { key: ProductBreakdownSort; label: string; align?: 'right' }) => (
    <th
      key={col.key}
      scope="col"
      aria-sort={sort === col.key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('px-3 py-2.5 font-semibold', col.align === 'right' && 'text-right')}
    >
      <button
        type="button"
        onClick={() => sortBy(col.key)}
        className={cn(
          'inline-flex items-center gap-1 uppercase tracking-wider hover:text-brand-indigo',
          sort === col.key ? 'text-brand-indigo' : 'text-brand-ink-soft',
        )}
      >
        {col.label}
        <span aria-hidden className={cn('text-[0.6rem]', sort !== col.key && 'opacity-30')}>
          {sort === col.key && dir === 'asc' ? '▲' : '▼'}
        </span>
      </button>
    </th>
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search products…"
          className="min-w-[200px] flex-1 rounded-full border border-brand-line bg-white px-4 py-2 text-[0.86rem] outline-none focus:border-brand-indigo focus:ring-2 focus:ring-brand-indigo/15 md:max-w-xs"
        />
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="rounded-full border border-brand-line bg-white px-3 py-2 text-[0.86rem] font-semibold text-brand-ink outline-none focus:border-brand-indigo"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={download}
          disabled={downloading}
          className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-brand-line bg-white px-4 py-2 text-[0.84rem] font-semibold text-brand-ink hover:bg-brand-cream disabled:opacity-50"
        >
          <svg
            viewBox="0 0 20 20"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            aria-hidden
          >
            <path
              d="M10 3v10m0 0-4-4m4 4 4-4M4 15v2h12v-2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {downloading ? 'Preparing…' : 'Export CSV'}
        </button>
      </div>

      {error && (
        <p className="mb-3 rounded-[10px] border border-brand-berry/30 bg-brand-berry/5 px-4 py-2 text-[0.85rem] text-brand-berry">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-[14px] border border-brand-line">
        <table className="w-full min-w-[760px] border-collapse text-[0.86rem]">
          <thead className="bg-brand-cream/50 text-left text-[0.7rem]">
            <tr>
              {COLUMNS.map(header)}
              {showProfit && header({ key: 'profit', label: 'Profit', align: 'right' })}
              <th
                scope="col"
                className="px-3 py-2.5 text-left font-semibold uppercase tracking-wider text-brand-ink-soft"
              >
                Share of sales
              </th>
              {header({ key: 'stock', label: 'Stock', align: 'right' })}
            </tr>
          </thead>
          <tbody className={cn(!data && 'opacity-50')}>
            {data?.items.map((r) => (
              <tr
                key={r.productId}
                className="border-t border-brand-line transition-colors hover:bg-brand-cream/30"
              >
                <td className="px-3 py-2.5">
                  <Link
                    href={`/admin/products/${r.productId}`}
                    className="group flex items-center gap-3"
                  >
                    <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-[10px] bg-brand-cream">
                      {r.imageUrl && (
                        <Image
                          src={r.imageUrl}
                          alt=""
                          fill
                          sizes="40px"
                          className="object-cover"
                          unoptimized
                        />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-brand-ink group-hover:text-brand-indigo">
                        {r.name}
                      </span>
                      <span className="block text-[0.74rem] text-brand-ink-soft">
                        {r.categoryName}
                        {r.cardOrders > 0 && ` · ${r.cardOrders} with a thank-you card`}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-brand-ink">
                  {r.units}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-brand-ink">{r.orders}</td>
                <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-brand-ink">
                  {lkr(r.revenue)}
                </td>
                {showProfit && (
                  <td className="px-3 py-2.5 text-right">
                    {r.costMissing ? (
                      <Link
                        href="/admin/costs"
                        className="rounded-full bg-brand-berry/10 px-2 py-[1px] text-[0.7rem] font-bold text-brand-berry-deep hover:underline"
                      >
                        Cost missing
                      </Link>
                    ) : r.profit == null ? (
                      <span className="text-brand-ink-soft">—</span>
                    ) : (
                      <>
                        <span
                          className={cn(
                            'block tabular-nums font-semibold',
                            r.profit < 0 ? 'text-brand-berry-deep' : 'text-brand-ink',
                          )}
                        >
                          {r.profit < 0 ? `− ${lkr(-r.profit)}` : lkr(r.profit)}
                        </span>
                        {r.margin != null && (
                          <span className="block text-[0.72rem] tabular-nums text-brand-ink-soft">
                            {(r.margin * 100).toFixed(0)}% margin
                          </span>
                        )}
                      </>
                    )}
                  </td>
                )}
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-20 overflow-hidden rounded-r-[4px] bg-brand-line/70">
                      <div
                        className="h-full rounded-r-[4px] bg-brand-indigo"
                        style={{ width: `${r.share * 100}%` }}
                      />
                    </div>
                    <span className="tabular-nums text-[0.78rem] text-brand-ink-soft">
                      {(r.share * 100).toFixed(r.share > 0 && r.share < 0.1 ? 1 : 0)}%
                    </span>
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <StockCell stock={r.stock} alert={r.lowStockAlert} active={r.isActive} />
                </td>
              </tr>
            ))}
            {data && data.items.length === 0 && (
              <tr>
                <td colSpan={colCount} className="px-3 py-8 text-center text-brand-ink-soft">
                  No products match.
                </td>
              </tr>
            )}
            {!data && !error && (
              <tr>
                <td colSpan={colCount} className="px-3 py-8 text-center text-brand-ink-soft">
                  Loading products…
                </td>
              </tr>
            )}
          </tbody>
          {data && data.total > 0 && (
            <tfoot className="border-t-2 border-brand-line bg-brand-cream/30 text-[0.82rem]">
              <tr>
                <td className="px-3 py-2.5 font-semibold text-brand-ink-soft">
                  {categoryId || debouncedQ ? 'Total for these products' : 'Total'}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums font-bold text-brand-ink">
                  {data.totals.units}
                </td>
                <td />
                <td className="px-3 py-2.5 text-right tabular-nums font-bold text-brand-ink">
                  {lkr(data.totals.revenue)}
                </td>
                {showProfit && <td />}
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {data && (
        <Pagination
          className="mt-4"
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
          noun="products"
          onPageChange={setPage}
          pageSizes={[10, 25, 50]}
          onPageSizeChange={(s) => {
            setPageSize(s);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}
