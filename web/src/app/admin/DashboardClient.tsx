'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AccountCard } from '@/components/features/account/AccountCard';
import { AttentionPanel } from '@/components/features/admin/dashboard/AttentionPanel';
import { RecentOrders } from '@/components/features/admin/dashboard/RecentOrders';
import { SalesSummary } from '@/components/features/admin/dashboard/SalesSummary';
import { adminApi } from '@/lib/adminApi';
import { useAuthStore } from '@/stores/authStore';
import type { AdminDashboardOverview, AdminDashboardStats } from '@/types/admin';

const CATALOG_STATS: Array<{ key: keyof AdminDashboardStats; label: string }> = [
  { key: 'activeProducts', label: 'Active products' },
  { key: 'activeCategories', label: 'Active categories' },
  { key: 'totalReviews', label: 'Reviews' },
];

const QUICK_ACTIONS = [
  { href: '/admin/orders', label: 'All orders', primary: true },
  { href: '/admin/products/new', label: '+ New product' },
  { href: '/admin/coupons/new', label: '+ New coupon' },
  { href: '/admin/analytics', label: 'Analytics' },
  { href: '/admin/settings', label: 'Settings' },
];

function ErrorNote({ message }: { message: string }) {
  return (
    <p className="rounded-[10px] border border-brand-berry/30 bg-brand-berry/5 px-4 py-2 text-[0.85rem] text-brand-berry">
      {message}
    </p>
  );
}

export function AdminDashboardClient() {
  const token = useAuthStore((s) => s.accessToken);
  const hydrated = useAuthStore((s) => s.hydrated);
  const [overview, setOverview] = useState<AdminDashboardOverview | null>(null);
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let ignore = false;
    adminApi
      .dashboardOverview(token)
      .then((data) => !ignore && setOverview(data))
      .catch((err: Error) => !ignore && setError(err.message));
    adminApi
      .dashboard(token)
      .then((data) => !ignore && setStats(data))
      .catch(() => undefined);
    return () => {
      ignore = true;
    };
  }, [token, hydrated]);

  const loading = !overview && !error;

  return (
    <div className="space-y-6">
      <AccountCard title="Needs attention" subtitle="Orders and stock waiting on you. Click a tile to open the list.">
        {error && <ErrorNote message={error} />}
        {loading && <p className="text-[0.9rem] text-brand-ink-soft">Loading…</p>}
        {overview && (
          <AttentionPanel
            attention={overview.attention}
            lowStock={stats?.lowStock ?? null}
            outOfStock={stats?.outOfStock ?? null}
          />
        )}
      </AccountCard>

      {overview && (
        <AccountCard title="Sales" subtitle="Orders placed, excluding cancelled and failed. Sri Lanka time.">
          <SalesSummary sales={overview.sales} codToCollect={overview.codToCollect} />
        </AccountCard>
      )}

      {overview && (
        <AccountCard
          title="Recent orders"
          actions={
            <Link href="/admin/orders" className="text-[0.86rem] font-semibold text-brand-indigo hover:underline">
              View all →
            </Link>
          }
        >
          <RecentOrders orders={overview.recentOrders} />
        </AccountCard>
      )}

      <AccountCard title="Quick actions">
        <div className="flex flex-wrap gap-3">
          {QUICK_ACTIONS.map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className={
                a.primary
                  ? 'rounded-full bg-brand-indigo px-4 py-2 text-[0.88rem] font-semibold text-white hover:bg-brand-indigo/90'
                  : 'rounded-full border border-brand-line bg-white px-4 py-2 text-[0.88rem] font-semibold text-brand-ink hover:bg-brand-cream'
              }
            >
              {a.label}
            </Link>
          ))}
        </div>
        {stats && (
          <p className="mt-4 text-[0.82rem] text-brand-ink-soft">
            {CATALOG_STATS.map((s) => `${stats[s.key]} ${s.label.toLowerCase()}`).join(' · ')}
          </p>
        )}
      </AccountCard>
    </div>
  );
}
