'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { costApi } from '@/lib/costApi';
import { cn } from '@/lib/utils';
import type { OrderCostDetail, OrderCostsUpdate } from '@/types/costs';
import {
  CostCard,
  FeeTag,
  amountText,
  costInput,
  dateTime,
  ghostButton,
  money,
  parseAmount,
  percent,
  primaryButton,
} from './ui';

interface Draft {
  items: Record<string, string>;
  /** Packaging per unit, per line. */
  packs: Record<string, string>;
  packaging: string;
  courier: string;
  courierActual: boolean;
  fee: string;
  feeActual: boolean;
}

const NON_SALE = ['CANCELLED', 'FAILED'];

function signed(v: number) {
  return v < 0 ? `− ${money(-v)}` : money(v);
}

/** What this order cost and earned, with every cost editable. Super admin only. */
export function OrderProfitPanel({
  orderNumber,
  token,
}: {
  orderNumber: string;
  token: string | null;
}) {
  const [data, setData] = useState<OrderCostDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    let ignore = false;
    costApi
      .orderCosts(orderNumber, token)
      .then((d) => !ignore && setData(d))
      .catch((e: Error) => !ignore && setError(e.message));
    return () => {
      ignore = true;
    };
  }, [orderNumber, token]);

  if (error) {
    return (
      <CostCard title="Profit">
        <p className="text-[0.88rem] text-brand-berry">{error}</p>
      </CostCard>
    );
  }
  if (!data) {
    return (
      <CostCard title="Profit">
        <div className="h-[140px] animate-pulse rounded-[14px] bg-brand-line/50" />
      </CostCard>
    );
  }

  const isCod = data.paymentMethod === 'COD';
  const feeLabel = isCod ? 'COD fee' : 'Payment fee';
  const p = data.profit;

  const startEdit = () =>
    setDraft({
      items: Object.fromEntries(data.lines.map((l) => [l.id, amountText(l.unitCost)])),
      packs: Object.fromEntries(data.lines.map((l) => [l.id, String(l.unitPackaging)])),
      packaging: String(data.packagingCost),
      courier: String(data.courierCost),
      courierActual: data.courierCostActual,
      fee: String(data.paymentFee),
      feeActual: data.paymentFeeActual,
    });

  const save = async () => {
    if (!draft) return;
    const num = (t: string) => parseAmount(t);
    const fields = [num(draft.packaging), num(draft.courier), num(draft.fee)];
    const itemValues = data.lines.map((l) => num(draft.items[l.id]));
    const packValues = data.lines.map((l) => num(draft.packs[l.id]) ?? 0);
    if (
      [...fields, ...itemValues, ...packValues].some((v) => Number.isNaN(v)) ||
      fields.some((v) => v === null)
    ) {
      toast.error('Check the amounts: each must be a number, and fees cannot be blank');
      return;
    }
    const body: OrderCostsUpdate = {
      items: data.lines.map((l, i) => ({
        id: l.id,
        unitCost: itemValues[i],
        unitPackaging: packValues[i],
      })),
      packagingCost: fields[0]!,
      courierCost: fields[1]!,
      courierCostActual: draft.courierActual,
      paymentFee: fields[2]!,
      paymentFeeActual: draft.feeActual,
    };
    setSaving(true);
    try {
      setData(await costApi.updateOrderCosts(orderNumber, body, token));
      setDraft(null);
      toast.success('Costs saved');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save costs');
    } finally {
      setSaving(false);
    }
  };

  const amountBox = (
    value: string,
    onChange: (v: string) => void,
    aria: string,
    placeholder = '',
  ) => (
    <div className="relative w-[130px]">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[0.7rem] text-brand-ink-soft">
        LKR
      </span>
      <input
        inputMode="decimal"
        aria-label={aria}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          costInput,
          'py-1.5 pl-10 text-right tabular-nums',
          Number.isNaN(parseAmount(value)) && 'border-brand-berry',
        )}
      />
    </div>
  );

  const actualToggle = (checked: boolean, onChange: (v: boolean) => void) => (
    <label className="flex items-center gap-1.5 text-[0.76rem] font-semibold text-brand-ink-soft">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 accent-[#1b0b80]"
      />
      Actual
    </label>
  );

  const counted = !NON_SALE.includes(data.status);

  return (
    <CostCard
      title="Profit"
      subtitle={
        counted
          ? 'Only you can see this. Costs were saved when the order was placed.'
          : 'This order is cancelled or failed, so it is not counted in profit.'
      }
      actions={
        draft ? (
          <div className="flex gap-2">
            <button type="button" onClick={() => setDraft(null)} className={ghostButton}>
              Cancel
            </button>
            <button type="button" onClick={save} disabled={saving} className={primaryButton}>
              {saving ? 'Saving…' : 'Save costs'}
            </button>
          </div>
        ) : (
          <button type="button" onClick={startEdit} className={ghostButton}>
            Edit costs
          </button>
        )
      }
    >
      {!data.recorded && (
        <p className="mb-3 rounded-[12px] bg-brand-gold/15 px-3.5 py-2.5 text-[0.82rem] text-[#7a5800]">
          Placed before costs were kept. Fill them in here, or for all older orders from the Costs
          page.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <table className="w-full text-[0.86rem]">
            <thead className="text-left text-[0.7rem] uppercase tracking-wider text-brand-ink-soft">
              <tr>
                <th className="pb-2 font-semibold">Item</th>
                <th className="pb-2 text-right font-semibold">Paid</th>
                <th className="pb-2 text-right font-semibold">Cost each</th>
                <th className="pb-2 text-right font-semibold">Packaging each</th>
                <th className="pb-2 text-right font-semibold">Profit</th>
              </tr>
            </thead>
            <tbody>
              {data.lines.map((l) => (
                <tr key={l.id} className="border-t border-brand-line align-middle">
                  <td className="py-2 pr-2">
                    <div className="text-brand-ink">{l.name}</div>
                    <div className="text-[0.74rem] text-brand-ink-soft">
                      × {l.quantity}
                      {l.addOnCost > 0 && ` · cards ${money(l.addOnCost)}`}
                    </div>
                  </td>
                  <td className="py-2 text-right tabular-nums text-brand-ink">
                    {money(l.revenue)}
                  </td>
                  <td className="py-2 text-right">
                    {draft ? (
                      <div className="flex justify-end">
                        {amountBox(
                          draft.items[l.id],
                          (v) => setDraft({ ...draft, items: { ...draft.items, [l.id]: v } }),
                          `Cost of ${l.name}`,
                          'Not set',
                        )}
                      </div>
                    ) : l.unitCost === null ? (
                      <span className="rounded-full bg-brand-berry/10 px-2 py-[1px] text-[0.7rem] font-bold text-brand-berry-deep">
                        Missing
                      </span>
                    ) : (
                      <span className="tabular-nums text-brand-ink">{money(l.unitCost)}</span>
                    )}
                  </td>
                  <td className="py-2 pl-2 text-right">
                    {draft ? (
                      <div className="flex justify-end">
                        {amountBox(
                          draft.packs[l.id],
                          (v) => setDraft({ ...draft, packs: { ...draft.packs, [l.id]: v } }),
                          `Packaging of ${l.name}`,
                          '0',
                        )}
                      </div>
                    ) : (
                      <span className="tabular-nums text-brand-ink">{money(l.unitPackaging)}</span>
                    )}
                  </td>
                  <td className="py-2 text-right tabular-nums font-semibold text-brand-ink">
                    {l.profit === null ? '—' : signed(l.profit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5">
          <dl className="divide-y divide-brand-line text-[0.86rem]">
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="font-semibold text-brand-ink">Customer paid</dt>
              <dd className="font-semibold tabular-nums text-brand-ink">{money(p.revenue)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-brand-ink-soft">Items{p.addOnCost > 0 && ' & cards'}</dt>
              <dd className="tabular-nums text-brand-ink">{signed(-(p.itemCost + p.addOnCost))}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-brand-ink-soft">Product packaging</dt>
              <dd className="tabular-nums text-brand-ink">{signed(-p.itemPackaging)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-brand-ink-soft">Parcel packaging</dt>
              <dd>
                {draft ? (
                  amountBox(
                    draft.packaging,
                    (v) => setDraft({ ...draft, packaging: v }),
                    'Parcel packaging',
                  )
                ) : (
                  <span className="tabular-nums text-brand-ink">{signed(-data.packagingCost)}</span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="flex items-center gap-2 text-brand-ink-soft">
                Courier
                {!draft && !data.isPickup && <FeeTag actual={data.courierCostActual} />}
              </dt>
              <dd className="flex items-center gap-2">
                {draft ? (
                  <>
                    {actualToggle(draft.courierActual, (v) =>
                      setDraft({ ...draft, courierActual: v }),
                    )}
                    {amountBox(
                      draft.courier,
                      (v) => setDraft({ ...draft, courier: v, courierActual: true }),
                      'Courier charge',
                    )}
                  </>
                ) : (
                  <span className="tabular-nums text-brand-ink">
                    {data.isPickup ? 'Pickup' : signed(-data.courierCost)}
                  </span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="flex items-center gap-2 text-brand-ink-soft">
                {feeLabel}
                {!draft && data.paymentFee > 0 && <FeeTag actual={data.paymentFeeActual} />}
              </dt>
              <dd className="flex items-center gap-2">
                {draft ? (
                  <>
                    {actualToggle(draft.feeActual, (v) => setDraft({ ...draft, feeActual: v }))}
                    {amountBox(
                      draft.fee,
                      (v) => setDraft({ ...draft, fee: v, feeActual: true }),
                      feeLabel,
                    )}
                  </>
                ) : (
                  <span className="tabular-nums text-brand-ink">{signed(-data.paymentFee)}</span>
                )}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="font-bold text-brand-indigo">Order profit</dt>
              <dd className="text-right">
                <span
                  className={cn(
                    'font-bold tabular-nums',
                    p.profit < 0 ? 'text-brand-berry-deep' : 'text-brand-indigo',
                  )}
                >
                  {signed(p.profit)}
                </span>
                <span className="ml-2 text-[0.76rem] text-brand-ink-soft">
                  {percent(p.revenue > 0 ? p.profit / p.revenue : null)}
                </span>
              </dd>
            </div>
          </dl>
          {p.missingCost && (
            <p className="mt-1 text-[0.78rem] text-brand-berry-deep">
              An item has no cost, so this profit is higher than it really is.
            </p>
          )}
        </div>
      </div>

      {data.history.length > 0 && (
        <div className="mt-4 border-t border-brand-line pt-3">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="text-[0.8rem] font-semibold text-brand-indigo hover:underline"
          >
            {showHistory ? 'Hide' : 'Show'} cost changes ({data.history.length})
          </button>
          {showHistory && (
            <ol className="mt-2 space-y-1.5 text-[0.8rem]">
              {data.history.map((h) => (
                <li key={h.id} className="text-brand-ink-soft">
                  <span className="text-brand-ink">
                    {h.label.replace(`${data.orderNumber} — `, '')}
                  </span>
                  : {h.oldValue ?? 'not set'} →{' '}
                  <b className="text-brand-ink">{h.newValue ?? 'not set'}</b>
                  <span className="ml-1.5">
                    · {dateTime(h.createdAt)}
                    {h.actorEmail && ` · ${h.actorEmail}`}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </CostCard>
  );
}
