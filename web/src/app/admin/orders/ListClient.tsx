'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AccountCard } from '@/components/features/account/AccountCard';
import { Pagination } from '@/components/features/admin/Pagination';
import { adminApi } from '@/lib/adminApi';
import {
  ORDER_CHANNEL_LABEL,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  PAYMENT_METHOD_LABEL,
} from '@/lib/orderStatus';
import { useAuthStore } from '@/stores/authStore';
import type { AdminOrderPage } from '@/types/admin';
import { displayEmail } from '@/lib/noEmail';

const STATUS_TABS: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'All' },
  ...[
    'PENDING',
    'PENDING_PAYMENT',
    'PROCESSING',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
    'FAILED',
  ].map((value) => ({ value, label: ORDER_STATUS_LABEL[value] })),
];

const STATUS_TONE = ORDER_STATUS_TONE;
const STATUS_LABEL = ORDER_STATUS_LABEL;

interface OrdersListClientProps {
  initialStatus: string;
  initialPaymentMethod: string | null;
  initialNeedsTracking: boolean;
  /** WEBSITE, WHATSAPP, ...; empty for every channel. */
  initialChannel: string;
}

function money(v: number, currency: string) {
  return `${currency} ${v.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function shortDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-LK', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function OrdersListClient({
  initialStatus,
  initialPaymentMethod,
  initialNeedsTracking,
  initialChannel,
}: OrdersListClientProps) {
  const token = useAuthStore((s) => s.accessToken);
  const hydrated = useAuthStore((s) => s.hydrated);
  const [status, setStatus] = useState<string>(initialStatus);
  // Extra filters arrive from dashboard links; shown as a removable chip.
  const [paymentMethod, setPaymentMethod] = useState<string | null>(initialPaymentMethod);
  const [needsTracking, setNeedsTracking] = useState(initialNeedsTracking);
  const [channel, setChannel] = useState(initialChannel);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [data, setData] = useState<AdminOrderPage | null>(null);
  // Tab counts from the last answer, kept while the next page loads.
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!hydrated) return;
    let ignore = false;
    setData(null);
    setError(null);
    adminApi
      .listOrdersPage(
        {
          status,
          paymentMethod: paymentMethod ?? undefined,
          channel: channel || undefined,
          needsTracking,
          q: debouncedQ || undefined,
          page,
          pageSize,
        },
        token,
      )
      .then((res) => {
        if (ignore) return;
        // Past the last page (e.g. after a filter shrank the list): go back to the last one.
        const lastPage = Math.max(1, Math.ceil(res.total / res.pageSize));
        if (res.page > lastPage) {
          setPage(lastPage);
          return;
        }
        setData(res);
        setCounts(res.statusCounts);
      })
      .catch((err: Error) => {
        if (!ignore) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [status, paymentMethod, needsTracking, channel, debouncedQ, page, pageSize, token, hydrated]);

  // A new filter or search starts again from page 1.
  const filterKey = `${status}|${paymentMethod}|${needsTracking}|${channel}|${debouncedQ}`;
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (filterKey !== lastFilterKey) {
    setLastFilterKey(filterKey);
    setPage(1);
  }
  const rows = data?.items ?? null;

  const extraFilters = [
    paymentMethod && (PAYMENT_METHOD_LABEL[paymentMethod] ?? paymentMethod),
    needsTracking && 'No tracking number',
  ].filter(Boolean);

  return (
    <AccountCard
      title="Orders"
      subtitle="View orders, change status, edit shipping, and confirm bank transfer payments."
      actions={
        <Link
          href="/admin/orders/new"
          className="rounded-full bg-brand-indigo px-4 py-2 text-[0.86rem] font-semibold text-white hover:bg-brand-indigo-deep"
        >
          + New order
        </Link>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setStatus(tab.value)}
            className={`rounded-full px-3 py-1 text-[0.78rem] font-semibold transition-colors ${
              status === tab.value
                ? 'bg-brand-indigo text-white'
                : 'border border-brand-line text-brand-ink hover:bg-brand-cream'
            }`}
          >
            {tab.label}
            {counts && (
              <span
                className={`ml-1.5 rounded-full px-1.5 text-[0.7rem] ${
                  status === tab.value ? 'bg-white/20' : 'bg-brand-cream text-brand-ink-soft'
                }`}
              >
                {(counts[tab.value] ?? 0).toLocaleString('en-LK')}
              </span>
            )}
          </button>
        ))}
      </div>

      {extraFilters.length > 0 && (
        <div className="mb-4 flex items-center gap-2 text-[0.82rem] text-brand-ink-soft">
          <span>Also filtered by:</span>
          <span className="rounded-full bg-brand-cream px-3 py-1 font-semibold text-brand-ink">
            {extraFilters.join(' · ')}
          </span>
          <button
            type="button"
            onClick={() => {
              setPaymentMethod(null);
              setNeedsTracking(false);
            }}
            className="font-semibold text-brand-indigo hover:underline"
          >
            Clear
          </button>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          aria-label="Where the order came from"
          className="rounded-[10px] border border-brand-line bg-white px-3 py-2 text-[0.88rem] font-semibold text-brand-ink outline-none focus:border-brand-indigo"
        >
          <option value="">All channels</option>
          {Object.entries(ORDER_CHANNEL_LABEL).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Search order #, name, email or phone…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-full rounded-[10px] border border-brand-line bg-white px-3 py-2 text-[0.88rem] outline-none focus:border-brand-indigo focus:ring-2 focus:ring-brand-indigo/20 md:max-w-md"
        />
      </div>

      {error && (
        <p className="mb-4 rounded-[10px] border border-brand-berry/30 bg-brand-berry/5 px-4 py-2 text-[0.85rem] text-brand-berry">
          {error}
        </p>
      )}
      {!rows && !error && <p className="text-[0.9rem] text-brand-ink-soft">Loading orders…</p>}
      {rows && rows.length === 0 && (
        <p className="text-[0.9rem] text-brand-ink-soft">No orders match.</p>
      )}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto rounded-[12px] border border-brand-line">
          <table className="w-full min-w-[820px] border-collapse text-[0.86rem]">
            <thead className="bg-brand-cream/50 text-left">
              <tr>
                <th className="px-3 py-2 font-semibold text-brand-ink">Order</th>
                <th className="px-3 py-2 font-semibold text-brand-ink">Customer</th>
                <th className="px-3 py-2 font-semibold text-brand-ink">Payment</th>
                <th className="px-3 py-2 font-semibold text-brand-ink">Status</th>
                <th className="px-3 py-2 font-semibold text-brand-ink">Total</th>
                <th className="px-3 py-2 font-semibold text-brand-ink">Date</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-brand-line">
                  <td className="px-3 py-2">
                    <div className="font-semibold text-brand-ink">
                      {row.orderNumber}
                      {row.channel !== 'WEBSITE' && (
                        <span className="ml-1.5 rounded-full bg-brand-sky/15 px-1.5 py-[1px] text-[0.66rem] font-bold text-brand-sky-deep">
                          {ORDER_CHANNEL_LABEL[row.channel] ?? row.channel}
                        </span>
                      )}
                    </div>
                    <div className="text-[0.72rem] text-brand-ink-soft">
                      {row.itemCount} {row.itemCount === 1 ? 'item' : 'items'}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-brand-ink">{row.customerName}</div>
                    <div className="text-[0.72rem] text-brand-ink-soft">{displayEmail(row.customerEmail)}</div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-brand-ink">
                      {PAYMENT_METHOD_LABEL[row.paymentMethod] ?? row.paymentMethod}
                    </div>
                    <div className="text-[0.72rem] text-brand-ink-soft">{row.paymentStatus}</div>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block rounded-full px-2 py-[1px] text-[0.72rem] font-semibold ${
                        STATUS_TONE[row.status] ?? 'bg-brand-cream text-brand-ink-soft'
                      }`}
                    >
                      {STATUS_LABEL[row.status] ?? row.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-semibold text-brand-ink">
                    {money(row.total, row.currency)}
                  </td>
                  <td className="px-3 py-2 text-brand-ink-soft">{shortDate(row.createdAt)}</td>
                  <td className="px-3 py-2 text-right">
                    <Link
                      href={`/admin/orders/${row.orderNumber}`}
                      className="rounded-full border border-brand-line px-3 py-1 text-[0.74rem] font-semibold text-brand-ink hover:bg-brand-cream"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.total > 0 && (
        <Pagination
          className="mt-4"
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
          noun="orders"
          onPageChange={(p) => {
            setPage(p);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          pageSizes={[25, 50, 100]}
          onPageSizeChange={(s) => {
            setPageSize(s);
            setPage(1);
          }}
        />
      )}
    </AccountCard>
  );
}
