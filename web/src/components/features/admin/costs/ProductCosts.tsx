'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { costApi } from '@/lib/costApi';
import { cn } from '@/lib/utils';
import type {
  CostTargetType,
  ProductCostChange,
  ProductCostField,
  ProductCostRow,
} from '@/types/costs';
import { CostCard, amountText, costInput, money, parseAmount, primaryButton } from './ui';

const key = (type: CostTargetType, id: string, field: ProductCostField) => `${type}:${id}:${field}`;

/** Profit on one unit after its cost and packaging, e.g. "LKR 1,100 · 55%". */
function MarginHint({
  price,
  cost,
  packaging,
}: {
  price: number;
  cost: number | null;
  packaging: number;
}) {
  if (cost === null || Number.isNaN(cost) || Number.isNaN(packaging)) {
    return <span className="text-brand-ink-soft">—</span>;
  }
  const profit = price - cost - packaging;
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

  /** Saved value of every editable cell, to spot what changed. */
  const saved = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const p of rows ?? []) {
      map.set(key('PRODUCT', p.productId, 'costPrice'), p.costPrice);
      map.set(key('PRODUCT', p.productId, 'packagingCost'), p.packagingCost);
      for (const o of p.options) {
        map.set(key(o.type, o.id, 'costPrice'), o.costPrice);
        map.set(key(o.type, o.id, 'packagingCost'), o.packagingCost);
      }
    }
    return map;
  }, [rows]);

  const textOf = (type: CostTargetType, id: string, field: ProductCostField) => {
    const k = key(type, id, field);
    return k in edits ? edits[k] : amountText(saved.get(k) ?? null);
  };
  const valueOf = (type: CostTargetType, id: string, field: ProductCostField) =>
    parseAmount(textOf(type, id, field));

  const changes: ProductCostChange[] = [];
  let invalid = false;
  for (const [k, text] of Object.entries(edits)) {
    const [type, id, field] = k.split(':') as [CostTargetType, string, ProductCostField];
    const value = parseAmount(text);
    if (Number.isNaN(value)) {
      invalid = true;
      continue;
    }
    if (value !== (saved.get(k) ?? null)) changes.push({ type, id, field, value });
  }

  const missingCost = (p: ProductCostRow) =>
    valueOf('PRODUCT', p.productId, 'costPrice') === null &&
    (p.options.length === 0 ||
      p.options.some((o) => o.isActive && valueOf(o.type, o.id, 'costPrice') === null));

  const visible = (rows ?? []).filter(
    (p) =>
      (!q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase())) &&
      (!missingOnly || missingCost(p)),
  );
  const missingCount = (rows ?? []).filter(missingCost).length;

  const save = async () => {
    if (invalid) {
      toast.error('Fix the amounts marked in red first');
      return;
    }
    if (changes.length === 0) return;
    setSaving(true);
    try {
      const r = await costApi.updateProductCosts(changes, token);
      toast.success(
        `Saved ${r.changed} change${r.changed === 1 ? '' : 's'}. New orders use them from now on.`,
      );
      setEdits({});
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save costs');
    } finally {
      setSaving(false);
    }
  };

  const cell = (type: CostTargetType, id: string, field: ProductCostField, placeholder: string) => {
    const k = key(type, id, field);
    const text = textOf(type, id, field);
    const bad = Number.isNaN(parseAmount(text));
    const changed = k in edits && parseAmount(text) !== (saved.get(k) ?? null);
    return (
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[0.74rem] text-brand-ink-soft">
          LKR
        </span>
        <input
          inputMode="decimal"
          aria-label={field === 'costPrice' ? 'Cost' : 'Packaging'}
          value={text}
          placeholder={placeholder}
          onChange={(e) => setEdits((s) => ({ ...s, [k]: e.target.value }))}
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

  const shown = (v: number | null) => (v === null || Number.isNaN(v) ? '' : String(v));

  return (
    <CostCard
      title="Product costs"
      subtitle="What one unit costs you to make or buy, and its own packaging (box, bag, label). Options and packs can have their own; leave one blank to use the product’s."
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
        <table className="w-full min-w-[860px] border-collapse text-[0.86rem]">
          <thead className="bg-brand-cream/50 text-left text-[0.7rem] uppercase tracking-wider text-brand-ink-soft">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Product / option</th>
              <th className="px-3 py-2.5 text-right font-semibold">Selling price</th>
              <th className="w-[150px] px-3 py-2.5 text-right font-semibold">Cost</th>
              <th className="w-[150px] px-3 py-2.5 text-right font-semibold">Packaging</th>
              <th className="px-3 py-2.5 text-right font-semibold">Profit per unit</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {!rows && !error && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-brand-ink-soft">
                  Loading products…
                </td>
              </tr>
            )}
            {rows && visible.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-brand-ink-soft">
                  {missingOnly ? 'Every product has a cost.' : 'No products match.'}
                </td>
              </tr>
            )}
            {visible.map((p) => {
              const productCost = valueOf('PRODUCT', p.productId, 'costPrice');
              const productPackaging = valueOf('PRODUCT', p.productId, 'packagingCost');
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
                  <td className="px-3 py-2.5">
                    {cell('PRODUCT', p.productId, 'costPrice', 'Not set')}
                  </td>
                  <td className="px-3 py-2.5">
                    {cell('PRODUCT', p.productId, 'packagingCost', '0')}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <MarginHint
                      price={p.price}
                      cost={productCost}
                      packaging={productPackaging ?? 0}
                    />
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
                  const cost = valueOf(o.type, o.id, 'costPrice') ?? productCost;
                  const packaging = valueOf(o.type, o.id, 'packagingCost') ?? productPackaging ?? 0;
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
                        {cell(o.type, o.id, 'costPrice', shown(productCost) || 'Not set')}
                      </td>
                      <td className="px-3 py-2">
                        {cell(o.type, o.id, 'packagingCost', shown(productPackaging) || '0')}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <MarginHint price={o.price} cost={cost} packaging={packaging} />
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
            ? 'An amount is not a valid number.'
            : changes.length === 0
              ? 'No changes. Type an amount to change it; clear it to remove.'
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
