'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { costApi } from '@/lib/costApi';
import { cn } from '@/lib/utils';
import type { CostTargetType, ProductCostChange, ProductCostRow } from '@/types/costs';
import { CostCard, amountText, costInput, money, parseAmount, primaryButton } from './ui';

const key = (type: CostTargetType, id: string) => `${type}:${id}`;

/** Profit on one unit at this cost, e.g. "LKR 1,100 · 55%". */
function MarginHint({ price, cost }: { price: number; cost: number | null }) {
  if (cost === null || Number.isNaN(cost)) return <span className="text-brand-ink-soft">—</span>;
  const profit = price - cost;
  const pct = price > 0 ? (profit / price) * 100 : 0;
  return (
    <span className={cn('tabular-nums', profit < 0 ? 'text-brand-berry-deep' : 'text-brand-ink')}>
      {profit < 0 ? `− ${money(-profit)}` : money(profit)}
      <span className="ml-1.5 text-[0.74rem] text-brand-ink-soft">{pct.toFixed(0)}%</span>
    </span>
  );
}

export function ProductCosts({
  token,
  onHistory,
}: {
  token: string | null;
  onHistory: (product: { id: string; name: string }) => void;
}) {
  const [rows, setRows] = useState<ProductCostRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const [missingOnly, setMissingOnly] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = () =>
    costApi
      .productCosts(token)
      .then((data) => {
        setRows(data);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  /** Saved cost of every editable row, to spot what changed. */
  const saved = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const p of rows ?? []) {
      map.set(key('PRODUCT', p.productId), p.costPrice);
      for (const o of p.options) map.set(key(o.type, o.id), o.costPrice);
    }
    return map;
  }, [rows]);

  const valueOf = (type: CostTargetType, id: string) => {
    const k = key(type, id);
    return k in edits ? edits[k] : amountText(saved.get(k) ?? null);
  };
  const costOf = (type: CostTargetType, id: string) => parseAmount(valueOf(type, id));

  const changes: ProductCostChange[] = [];
  let invalid = false;
  for (const [k, text] of Object.entries(edits)) {
    const [type, id] = k.split(':') as [CostTargetType, string];
    const value = parseAmount(text);
    if (Number.isNaN(value)) {
      invalid = true;
      continue;
    }
    if (value !== (saved.get(k) ?? null)) changes.push({ type, id, costPrice: value });
  }

  const missingCost = (p: ProductCostRow) =>
    costOf('PRODUCT', p.productId) === null &&
    (p.options.length === 0 || p.options.some((o) => o.isActive && costOf(o.type, o.id) === null));

  const visible = (rows ?? []).filter(
    (p) =>
      (!q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase())) &&
      (!missingOnly || missingCost(p)),
  );
  const missingCount = (rows ?? []).filter(missingCost).length;

  const save = async () => {
    if (invalid) {
      toast.error('Fix the costs marked in red first');
      return;
    }
    if (changes.length === 0) return;
    setSaving(true);
    try {
      const r = await costApi.updateProductCosts(changes, token);
      toast.success(
        `Saved ${r.changed} cost${r.changed === 1 ? '' : 's'}. New orders use them from now on.`,
      );
      setEdits({});
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save costs');
    } finally {
      setSaving(false);
    }
  };

  const costCell = (type: CostTargetType, id: string, placeholder: string) => {
    const text = valueOf(type, id);
    const bad = Number.isNaN(parseAmount(text));
    const changed =
      key(type, id) in edits && parseAmount(text) !== (saved.get(key(type, id)) ?? null);
    return (
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[0.74rem] text-brand-ink-soft">
          LKR
        </span>
        <input
          inputMode="decimal"
          aria-label="Cost"
          value={text}
          placeholder={placeholder}
          onChange={(e) => setEdits((s) => ({ ...s, [key(type, id)]: e.target.value }))}
          className={cn(
            costInput,
            'pl-11 text-right tabular-nums',
            bad && 'border-brand-berry ring-2 ring-brand-berry/15',
            changed && !bad && 'border-brand-gold bg-brand-gold/[0.06]',
          )}
        />
      </div>
    );
  };

  return (
    <CostCard
      title="Product costs"
      subtitle="What one unit costs you to make or buy. Options and packs can have their own cost; leave one blank to use the product cost."
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search products"
          aria-label="Search products"
          className={cn(costInput, 'max-w-xs')}
        />
        <button
          type="button"
          onClick={() => setMissingOnly((v) => !v)}
          aria-pressed={missingOnly}
          className={cn(
            'rounded-full border px-3.5 py-2 text-[0.82rem] font-semibold transition',
            missingOnly
              ? 'border-brand-berry bg-brand-berry/10 text-brand-berry-deep'
              : 'border-brand-line text-brand-ink-soft hover:border-brand-indigo/40',
          )}
        >
          Missing a cost {rows ? `(${missingCount})` : ''}
        </button>
      </div>

      {error && <p className="mb-3 text-[0.88rem] text-brand-berry">{error}</p>}

      <div className="overflow-x-auto rounded-[14px] border border-brand-line">
        <table className="w-full min-w-[720px] border-collapse text-[0.86rem]">
          <thead className="bg-brand-cream/50 text-left text-[0.7rem] uppercase tracking-wider text-brand-ink-soft">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Product / option</th>
              <th className="px-3 py-2.5 text-right font-semibold">Selling price</th>
              <th className="w-[170px] px-3 py-2.5 text-right font-semibold">Cost</th>
              <th className="px-3 py-2.5 text-right font-semibold">Profit per unit</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {!rows && !error && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-brand-ink-soft">
                  Loading products…
                </td>
              </tr>
            )}
            {rows && visible.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-brand-ink-soft">
                  {missingOnly ? 'Every product has a cost.' : 'No products match.'}
                </td>
              </tr>
            )}
            {visible.map((p) => {
              const productCost = costOf('PRODUCT', p.productId);
              return [
                <tr key={p.productId} className="border-t border-brand-line bg-white">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-brand-ink">{p.name}</span>
                      {!p.isActive && (
                        <span className="rounded-full bg-brand-gold/20 px-2 py-[1px] text-[0.66rem] font-bold text-[#8a6400]">
                          Hidden
                        </span>
                      )}
                    </div>
                    <div className="text-[0.74rem] text-brand-ink-soft">{p.categoryName}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-brand-ink">
                    {money(p.price)}
                  </td>
                  <td className="px-3 py-2.5">{costCell('PRODUCT', p.productId, 'Not set')}</td>
                  <td className="px-3 py-2.5 text-right">
                    <MarginHint price={p.price} cost={productCost} />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onHistory({ id: p.productId, name: p.name })}
                      className="text-[0.78rem] font-semibold text-brand-indigo hover:underline"
                    >
                      History
                    </button>
                  </td>
                </tr>,
                ...p.options.map((o) => {
                  const own = costOf(o.type, o.id);
                  return (
                    <tr key={o.id} className="border-t border-brand-line/60 bg-brand-paper/60">
                      <td className="py-2 pl-8 pr-3">
                        <span className="text-brand-ink">{o.label}</span>
                        <span className="ml-2 text-[0.72rem] text-brand-ink-soft">
                          {o.type === 'PACK' ? 'pack' : 'option'}
                          {!o.isActive && ' · off'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-brand-ink-soft">
                        {money(o.price)}
                      </td>
                      <td className="px-3 py-2">
                        {costCell(
                          o.type,
                          o.id,
                          productCost === null || Number.isNaN(productCost)
                            ? 'Not set'
                            : `${productCost}`,
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <MarginHint price={o.price} cost={own ?? productCost} />
                      </td>
                      <td />
                    </tr>
                  );
                }),
              ];
            })}
          </tbody>
        </table>
      </div>

      <div
        className={cn(
          'sticky bottom-3 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-brand-line bg-white/95 px-4 py-3 shadow-[0_12px_30px_-14px_rgba(27,11,128,0.35)] backdrop-blur transition',
          changes.length === 0 && !invalid && 'opacity-70',
        )}
      >
        <span className="text-[0.84rem] text-brand-ink-soft">
          {invalid
            ? 'A cost is not a valid amount.'
            : changes.length === 0
              ? 'No changes. Type a cost to change it; clear it to remove.'
              : `${changes.length} change${changes.length === 1 ? '' : 's'}, kept in the history.`}
        </span>
        <div className="flex gap-2">
          {changes.length > 0 && (
            <button
              type="button"
              onClick={() => setEdits({})}
              className="rounded-full px-4 py-2 text-[0.84rem] font-semibold text-brand-ink-soft hover:text-brand-ink"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={save}
            disabled={saving || invalid || changes.length === 0}
            className={primaryButton}
          >
            {saving ? 'Saving…' : 'Save costs'}
          </button>
        </div>
      </div>
    </CostCard>
  );
}
