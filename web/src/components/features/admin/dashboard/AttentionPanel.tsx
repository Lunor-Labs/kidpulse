import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { AdminDashboardAttention } from '@/types/admin';

interface AttentionPanelProps {
  attention: AdminDashboardAttention;
  lowStock: number | null;
  outOfStock: number | null;
}

interface Tile {
  label: string;
  count: number;
  href: string;
  hint: string;
  /** Extra line shown in red when something is urgent, e.g. overdue transfers. */
  alert?: string | null;
}

export function AttentionPanel({ attention, lowStock, outOfStock }: AttentionPanelProps) {
  const tiles: Tile[] = [
    {
      label: 'New COD orders',
      count: attention.newOrders,
      href: '/admin/orders?status=PENDING',
      hint: 'Confirm and start packing',
    },
    {
      label: 'Bank transfers to confirm',
      count: attention.bankTransfersAwaiting,
      href: '/admin/orders?status=PENDING_PAYMENT&paymentMethod=BANK_TRANSFER',
      hint: 'Check the bank, then confirm',
      alert:
        attention.bankTransfersOverdue > 0
          ? `${attention.bankTransfersOverdue} past the deadline`
          : null,
    },
    {
      label: 'To ship',
      count: attention.toShip,
      href: '/admin/orders?status=PROCESSING&needsTracking=1',
      hint: 'Processing, no Koombiyo tracking yet',
    },
    {
      label: 'Failed payments',
      count: attention.failedPayments,
      href: '/admin/orders?status=FAILED',
      hint: 'Card payments that did not go through',
    },
  ];
  if (lowStock !== null) {
    tiles.push({
      label: 'Low stock',
      count: lowStock,
      href: '/admin/products?stock=low',
      hint: 'At or below the alert level',
      alert: outOfStock ? `${outOfStock} out of stock` : null,
    });
  }

  const allClear = tiles.every((t) => t.count === 0);

  return (
    <div>
      {allClear && (
        <p className="mb-3 text-[0.88rem] text-brand-olive">All clear: nothing is waiting on you.</p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((tile) => {
          const active = tile.count > 0;
          return (
            <Link
              key={tile.label}
              href={tile.href}
              className={cn(
                'rounded-[14px] border p-4 transition-colors hover:border-brand-indigo',
                active ? 'border-brand-gold-deep/50 bg-brand-gold/10' : 'border-brand-line bg-brand-cream/30'
              )}
            >
              <div className="text-[0.72rem] font-semibold uppercase tracking-widest text-brand-ink-soft">
                {tile.label}
              </div>
              <div
                className={cn(
                  'mt-2 text-2xl font-bold',
                  active ? 'text-brand-ink' : 'text-brand-ink-soft/60'
                )}
              >
                {tile.count}
              </div>
              <div className="mt-1 text-[0.76rem] leading-snug text-brand-ink-soft">{tile.hint}</div>
              {tile.alert && (
                <div className="mt-1 text-[0.76rem] font-semibold text-brand-berry">{tile.alert}</div>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
