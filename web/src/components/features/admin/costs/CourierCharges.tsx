'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Pagination } from '@/components/features/admin/Pagination';
import { costApi } from '@/lib/costApi';
import { ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL } from '@/lib/orderStatus';
import { cn } from '@/lib/utils';
import type { CourierChargeRow, Paged } from '@/types/costs';
import { CostCard, FeeTag, costInput, money, parseAmount, primaryButton, shortDate } from './ui';

interface RowEdit {
  courier: string;
  fee: string;
  /** Ticked rows are saved as actual. */
  confirmed: boolean;
}

/** Orders whose courier charge or COD fee is still an estimate: type in the courier's statement. */
export function CourierCharges({ token }: { token: string | null }) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [data, setData] = useState<Paged<CourierChargeRow> | null>(null);
  const [edits, setEdits] = useState<Record<string, RowEdit>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let ignore = false;
    costApi
      .courierCharges({ page, pageSize: 25, q: debouncedQ || undefined }, token)
      .then((d) => {
        if (ignore) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => !ignore && setError(e.message));
    return () => {
      ignore = true;
    };
  }, [token, page, debouncedQ, version]);

  const editOf = (r: CourierChargeRow): RowEdit =>
    edits[r.orderNumber] ?? {
      courier: String(r.courierCost),
      fee: String(r.paymentFee),
      confirmed: false,
    };

  const update = (r: CourierChargeRow, patch: Partial<RowEdit>) =>
    setEdits((s) => ({ ...s, [r.orderNumber]: { ...editOf(r), confirmed: true, ...patch } }));

  const confirmed = (data?.items ?? []).filter((r) => editOf(r).confirmed);
  const invalid = confirmed.some((r) => {
    const e = editOf(r);
    const c = parseAmount(e.courier);
    const f = parseAmount(e.fee);
    return (
      c === null ||
      Number.isNaN(c) ||
      (r.paymentMethod === 'COD' && (f === null || Number.isNaN(f)))
    );
  });

  const save = async () => {
    if (confirmed.length === 0 || invalid) return;
    setSaving(true);
    try {
      const r = await costApi.saveCourierCharges(
        confirmed.map((row) => {
          const e = editOf(row);
          return {
            orderNumber: row.orderNumber,
            courierCost: parseAmount(e.courier) ?? 0,
            ...(row.paymentMethod === 'COD' && { paymentFee: parseAmount(e.fee) ?? 0 }),
          };
        }),
        token,
      );
      toast.success(`Saved actual charges for ${r.saved} order${r.saved === 1 ? '' : 's'}`);
      setEdits({});
      setVersion((v) => v + 1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const amountInput = (value: string, onChange: (v: string) => void, label: string) => {
    const parsed = parseAmount(value);
    return (
      <input
        inputMode="decimal"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          costInput,
          'w-[110px] text-right tabular-nums',
          (parsed === null || Number.isNaN(parsed)) &&
            'border-brand-berry ring-2 ring-brand-berry/15',
        )}
      />
    );
  };

  return (
    <CostCard
      title="Courier charges"
      subtitle="Orders still using the estimated courier charge or COD fee, oldest first. Type what the courier statement says, or tick a row if the estimate was right."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Order number, e.g. KP-10234"
          aria-label="Search by order number"
          className={cn(costInput, 'max-w-xs')}
        />
        {data && (
          <span className="text-[0.82rem] text-brand-ink-soft">
            {data.total} order{data.total === 1 ? '' : 's'} waiting for actual charges
          </span>
        )}
      </div>

      {error && <p className="mb-3 text-[0.88rem] text-brand-berry">{error}</p>}

      <div className="overflow-x-auto rounded-[14px] border border-brand-line">
        <table className="w-full min-w-[820px] border-collapse text-[0.86rem]">
          <thead className="bg-brand-cream/50 text-left text-[0.7rem] uppercase tracking-wider text-brand-ink-soft">
            <tr>
              <th className="w-10 px-3 py-2.5" />
              <th className="px-3 py-2.5 font-semibold">Order</th>
              <th className="px-3 py-2.5 font-semibold">Customer</th>
              <th className="px-3 py-2.5 font-semibold">Payment</th>
              <th className="px-3 py-2.5 text-right font-semibold">Total</th>
              <th className="px-3 py-2.5 text-right font-semibold">Courier charge</th>
              <th className="px-3 py-2.5 text-right font-semibold">COD fee</th>
            </tr>
          </thead>
          <tbody>
            {!data && !error && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-brand-ink-soft">
                  Loading…
                </td>
              </tr>
            )}
            {data && data.items.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-brand-ink-soft">
                  All caught up. Every order has its actual charges.
                </td>
              </tr>
            )}
            {data?.items.map((r) => {
              const e = editOf(r);
              return (
                <tr
                  key={r.orderNumber}
                  className={cn(
                    'border-t border-brand-line',
                    e.confirmed && 'bg-brand-olive/[0.06]',
                  )}
                >
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Save ${r.orderNumber} as actual`}
                      checked={e.confirmed}
                      onChange={(ev) => update(r, { confirmed: ev.target.checked })}
                      className="h-4 w-4 accent-[#1b0b80]"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/admin/orders/${r.orderNumber}`}
                      className="font-semibold text-brand-indigo hover:underline"
                    >
                      {r.orderNumber}
                    </Link>
                    <div className="text-[0.74rem] text-brand-ink-soft">
                      {shortDate(r.createdAt)} · {ORDER_STATUS_LABEL[r.status] ?? r.status}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="text-brand-ink">{r.customerName}</div>
                    <div className="text-[0.74rem] text-brand-ink-soft">{r.city}</div>
                  </td>
                  <td className="px-3 py-2.5 text-brand-ink-soft">
                    {PAYMENT_METHOD_LABEL[r.paymentMethod] ?? r.paymentMethod}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-brand-ink">
                    {money(r.total)}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center justify-end gap-2">
                      {!r.courierCostActual && !e.confirmed && <FeeTag actual={false} />}
                      {r.courierCostActual ? (
                        <span className="tabular-nums">{money(r.courierCost)}</span>
                      ) : (
                        amountInput(
                          e.courier,
                          (v) => update(r, { courier: v }),
                          `Courier charge for ${r.orderNumber}`,
                        )
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center justify-end gap-2">
                      {r.paymentMethod === 'COD' ? (
                        <>
                          {!r.paymentFeeActual && !e.confirmed && <FeeTag actual={false} />}
                          {amountInput(
                            e.fee,
                            (v) => update(r, { fee: v }),
                            `COD fee for ${r.orderNumber}`,
                          )}
                        </>
                      ) : (
                        <span className="text-brand-ink-soft">—</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {data && data.total > data.pageSize && (
        <Pagination
          className="mt-4"
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
          onPageChange={(p) => {
            setPage(p);
            setEdits({});
          }}
          noun="orders"
        />
      )}

      <div className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-brand-line bg-white/95 px-4 py-3 shadow-[0_12px_30px_-14px_rgba(27,11,128,0.35)] backdrop-blur">
        <span className="text-[0.84rem] text-brand-ink-soft">
          {invalid
            ? 'Enter an amount for every ticked order.'
            : confirmed.length === 0
              ? 'Edit or tick the orders on the statement.'
              : `${confirmed.length} order${confirmed.length === 1 ? '' : 's'} will be saved as actual.`}
        </span>
        <button
          type="button"
          onClick={save}
          disabled={saving || invalid || confirmed.length === 0}
          className={primaryButton}
        >
          {saving ? 'Saving…' : 'Save actual charges'}
        </button>
      </div>
    </CostCard>
  );
}
