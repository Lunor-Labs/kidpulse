'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { costApi } from '@/lib/costApi';
import { cn } from '@/lib/utils';
import type { CostSettings } from '@/types/costs';
import { CostHistory } from './CostHistory';
import { CostCard, amountText, costInput, parseAmount, primaryButton } from './ui';

const FIELDS: Array<{ key: keyof CostSettings; label: string; help: string; unit: 'LKR' | '%' }> = [
  {
    key: 'payhereFeePercent',
    label: 'PayHere fee',
    help: 'Taken from every card payment. Exact, so these orders are never estimated.',
    unit: '%',
  },
  {
    key: 'codFee',
    label: 'COD fee',
    help: 'What the courier charges to collect cash. Estimated until you enter the actual.',
    unit: 'LKR',
  },
  {
    key: 'courierCost',
    label: 'Courier charge per parcel',
    help: 'What the courier charges you to deliver. Estimated until you enter the actual.',
    unit: 'LKR',
  },
  {
    key: 'packagingCost',
    label: 'Parcel packaging per order',
    help: 'Outer box, bubble wrap and tape for the parcel. Each product’s own packaging is set under Product costs.',
    unit: 'LKR',
  },
  {
    key: 'giftCardCost',
    label: 'Thank-you card (each)',
    help: 'Printing one personalised card. Added once per gift.',
    unit: 'LKR',
  },
];

export function FeeSettings({ token }: { token: string | null }) {
  const [saved, setSaved] = useState<CostSettings | null>(null);
  const [form, setForm] = useState<Record<keyof CostSettings, string> | null>(null);
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    costApi
      .settings(token)
      .then((s) => {
        setSaved(s);
        setForm(
          Object.fromEntries(FIELDS.map((f) => [f.key, amountText(s[f.key])])) as Record<
            keyof CostSettings,
            string
          >,
        );
      })
      .catch((e: Error) => toast.error(e.message));
  }, [token]);

  if (!form || !saved) {
    return (
      <CostCard title="Fees">
        <div className="h-[260px] animate-pulse rounded-[14px] bg-brand-line/50" />
      </CostCard>
    );
  }

  const parsed = Object.fromEntries(
    FIELDS.map((f) => [f.key, parseAmount(form[f.key]) ?? 0]),
  ) as unknown as CostSettings;
  const bad = FIELDS.filter(
    (f) => Number.isNaN(parsed[f.key]) || (f.unit === '%' && parsed[f.key] > 100),
  ).map((f) => f.key);
  const changed = FIELDS.filter((f) => parsed[f.key] !== saved[f.key]);

  const save = async () => {
    if (bad.length > 0 || changed.length === 0) return;
    setSaving(true);
    try {
      const next = await costApi.updateSettings(
        Object.fromEntries(changed.map((f) => [f.key, parsed[f.key]])),
        token,
      );
      setSaved(next);
      setVersion((v) => v + 1);
      toast.success('Saved. New orders use these from now on; existing orders keep theirs.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <CostCard
        className="lg:col-span-7"
        title="Fees"
        subtitle="Copied onto every new order when it is placed. Changing them never changes past orders."
      >
        <div className="space-y-4">
          {FIELDS.map((f) => (
            <div key={f.key} className="grid gap-2 sm:grid-cols-[1fr_180px] sm:items-center">
              <div>
                <label
                  htmlFor={`fee-${f.key}`}
                  className="text-[0.9rem] font-semibold text-brand-ink"
                >
                  {f.label}
                </label>
                <p className="text-[0.78rem] text-brand-ink-soft">{f.help}</p>
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[0.74rem] text-brand-ink-soft">
                  {f.unit}
                </span>
                <input
                  id={`fee-${f.key}`}
                  inputMode="decimal"
                  value={form[f.key]}
                  placeholder="0"
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  className={cn(
                    costInput,
                    'pl-11 text-right tabular-nums',
                    bad.includes(f.key) && 'border-brand-berry ring-2 ring-brand-berry/15',
                  )}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6 flex items-center justify-end gap-3 border-t border-brand-line pt-4">
          <span className="text-[0.8rem] text-brand-ink-soft">
            {changed.length > 0 ? `${changed.length} unsaved` : 'All saved'}
          </span>
          <button
            type="button"
            onClick={save}
            disabled={saving || bad.length > 0 || changed.length === 0}
            className={primaryButton}
          >
            {saving ? 'Saving…' : 'Save fees'}
          </button>
        </div>
      </CostCard>

      <div className="lg:col-span-5">
        <CostHistory key={version} token={token} group="settings" compact title="Fee changes" />
      </div>
    </div>
  );
}
