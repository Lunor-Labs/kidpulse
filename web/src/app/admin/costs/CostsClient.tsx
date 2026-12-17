'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CourierCharges } from '@/components/features/admin/costs/CourierCharges';
import { CostHistory } from '@/components/features/admin/costs/CostHistory';
import { FeeSettings } from '@/components/features/admin/costs/FeeSettings';
import { ProductCosts } from '@/components/features/admin/costs/ProductCosts';
import { SuperAdminOnly, ghostButton } from '@/components/features/admin/costs/ui';
import { costApi } from '@/lib/costApi';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import type { MissingCosts } from '@/types/costs';

export type CostsTab = 'products' | 'fees' | 'courier' | 'history';

const TABS: Array<{ key: CostsTab; label: string }> = [
  { key: 'products', label: 'Product costs' },
  { key: 'fees', label: 'Fees' },
  { key: 'courier', label: 'Courier charges' },
  { key: 'history', label: 'History' },
];

export function CostsClient({ initialTab }: { initialTab: CostsTab }) {
  const token = useAuthStore((s) => s.accessToken);
  const hydrated = useAuthStore((s) => s.hydrated);
  const isSuperAdmin = useAuthStore((s) => s.user?.role === 'super_admin');
  const [tab, setTab] = useState<CostsTab>(initialTab);
  const [historyFor, setHistoryFor] = useState<{ id: string; name: string } | null>(null);
  const [missing, setMissing] = useState<MissingCosts | null>(null);
  const [filling, setFilling] = useState(false);

  useEffect(() => {
    if (!hydrated || !isSuperAdmin) return;
    costApi
      .missing(token)
      .then(setMissing)
      .catch(() => undefined);
  }, [hydrated, isSuperAdmin, token, tab]);

  const go = (next: CostsTab) => {
    setTab(next);
    window.history.replaceState(
      null,
      '',
      next === 'products' ? '/admin/costs' : `/admin/costs?tab=${next}`,
    );
  };

  if (!hydrated) return null;
  if (!isSuperAdmin) return <SuperAdminOnly />;

  const fill = async () => {
    if (
      !window.confirm(
        'Fill in what is missing using today’s costs and fees? Older orders get estimated fees; nothing already entered is changed.',
      )
    )
      return;
    setFilling(true);
    try {
      const r = await costApi.fillMissing(token);
      setMissing(r);
      toast.success(`Filled ${r.ordersFilled} orders’ fees and ${r.linesFilled} item costs`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not fill in costs');
    } finally {
      setFilling(false);
    }
  };

  const showMissing = missing && (missing.ordersNotRecorded > 0 || missing.linesMissingCost > 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[0.78rem] font-semibold uppercase tracking-[0.1em] text-brand-ink-soft">
            Super admin
          </p>
          <h1 className="font-chewy text-[2.1rem] leading-tight text-brand-indigo">Costs</h1>
          <p className="mt-1 max-w-2xl text-[0.9rem] text-brand-ink-soft">
            What things cost you. Each order keeps the costs from the day it was placed, so changing
            a cost here only affects new orders.
          </p>
        </div>
        <Link href="/admin/expenses" className={ghostButton}>
          Monthly expenses →
        </Link>
      </header>

      {showMissing && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-brand-gold/40 bg-brand-gold/10 px-5 py-4">
          <div className="text-[0.86rem] text-brand-ink">
            <span className="font-bold">Some orders have no costs yet.</span>{' '}
            {missing.ordersNotRecorded > 0 &&
              `${missing.ordersNotRecorded} orders are from before costs were kept. `}
            {missing.linesMissingCost > 0 &&
              `${missing.linesMissingCost} order items have no cost. `}
            Add product costs first, then fill these in from today’s costs.
          </div>
          <button type="button" onClick={fill} disabled={filling} className={ghostButton}>
            {filling ? 'Filling in…' : 'Fill in from current costs'}
          </button>
        </div>
      )}

      <nav
        className="flex gap-1 overflow-x-auto rounded-full border border-brand-line bg-white p-1"
        aria-label="Cost sections"
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => go(t.key)}
            aria-current={tab === t.key ? 'page' : undefined}
            className={cn(
              'shrink-0 rounded-full px-4 py-2 text-[0.86rem] font-semibold transition',
              tab === t.key
                ? 'bg-brand-indigo text-white'
                : 'text-brand-ink-soft hover:text-brand-indigo',
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'products' && (
        <ProductCosts
          token={token}
          onHistory={(p) => {
            setHistoryFor(p);
            go('history');
          }}
        />
      )}
      {tab === 'fees' && <FeeSettings token={token} />}
      {tab === 'courier' && <CourierCharges token={token} />}
      {tab === 'history' && (
        <CostHistory
          token={token}
          product={historyFor}
          onClearProduct={() => setHistoryFor(null)}
        />
      )}
    </div>
  );
}
