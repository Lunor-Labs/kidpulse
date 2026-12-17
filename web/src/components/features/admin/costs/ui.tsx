'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The white card used across the admin cost pages. */
export function CostCard({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'min-w-0 rounded-[20px] border border-brand-line bg-white p-5 shadow-[0_1px_2px_rgba(28,21,48,0.04),0_12px_32px_-18px_rgba(27,11,128,0.18)] sm:p-6',
        className,
      )}
    >
      {(title || actions) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="font-chewy text-[1.3rem] leading-tight text-brand-indigo">{title}</h2>
            )}
            {subtitle && <p className="mt-0.5 text-[0.82rem] text-brand-ink-soft">{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export const costInput =
  'w-full rounded-[10px] border border-brand-line bg-white px-3 py-2 text-[0.88rem] text-brand-ink outline-none transition focus:border-brand-indigo focus:ring-2 focus:ring-brand-indigo/15';

export const primaryButton =
  'inline-flex items-center justify-center rounded-full bg-brand-indigo px-5 py-2.5 text-[0.86rem] font-bold text-white shadow-[0_8px_20px_-10px_rgba(27,11,128,0.7)] transition hover:bg-brand-indigo-deep disabled:cursor-not-allowed disabled:opacity-50';

export const ghostButton =
  'inline-flex items-center justify-center rounded-full border border-brand-line bg-white px-4 py-2 text-[0.84rem] font-semibold text-brand-ink transition hover:border-brand-indigo/40 disabled:opacity-50';

/** LKR with cents only when there are any. */
export function money(v: number): string {
  return `LKR ${v.toLocaleString('en-LK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function percent(v: number | null): string {
  return v === null ? '—' : `${(v * 100).toFixed(1)}%`;
}

/** Turns a typed amount into a number; blank is null. */
export function parseAmount(text: string): number | null {
  const t = text.replace(/,/g, '').trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}

export function amountText(v: number | null): string {
  return v === null ? '' : String(v);
}

/** Small "estimated" / "actual" marker. */
export function FeeTag({ actual }: { actual: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2 py-[1px] text-[0.66rem] font-bold',
        actual ? 'bg-brand-olive/15 text-[#4f6a0c]' : 'bg-brand-gold/20 text-[#8a6400]',
      )}
    >
      {actual ? 'Actual' : 'Estimated'}
    </span>
  );
}

/** Shown to staff who open a super-admin page. */
export function SuperAdminOnly() {
  return (
    <div className="rounded-[20px] border border-brand-line bg-white p-10 text-center">
      <h1 className="font-chewy text-[1.6rem] text-brand-indigo">Super admin only</h1>
      <p className="mt-2 text-[0.9rem] text-brand-ink-soft">
        Costs, profit and expenses are visible to the super admin only.
      </p>
    </div>
  );
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-LK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Colombo',
  });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-LK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Colombo',
  });
}
