'use client';

import { useAuthStore } from '@/stores/authStore';
import Link from 'next/link';

export function OrderAuthGuard({
  orderNumber,
  children,
}: {
  orderNumber: string;
  children: React.ReactNode;
}) {
  const token = useAuthStore((s) => s.accessToken);
  const hydrated = useAuthStore((s) => s.hydrated);

  if (!hydrated) return null;

  if (!token) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-[16px] border border-brand-line bg-white p-8 text-center shadow-sm">
          <div className="mb-4 text-3xl">🔒</div>
          <h2 className="mb-2 text-[1.1rem] font-bold text-brand-ink">
            Sign in to view your order
          </h2>
          <p className="mb-6 text-[0.88rem] text-brand-ink-soft">
            Your order <span className="font-semibold text-brand-ink">{orderNumber}</span> is confirmed.
            Sign in to your account to see the full details and track your delivery.
          </p>
          <div className="flex flex-col gap-3">
            <Link
              href={`/sign-in?redirect=/account/orders/${orderNumber}`}
              className="w-full rounded-full bg-brand-indigo px-4 py-2.5 text-[0.9rem] font-semibold text-white hover:bg-brand-indigo/90"
            >
              Sign in
            </Link>
            <Link
              href={`/reset-password?redirect=/account/orders/${orderNumber}`}
              className="w-full rounded-full border border-brand-indigo px-4 py-2.5 text-[0.9rem] font-semibold text-brand-indigo hover:bg-brand-cream"
            >
              Don't have a password? Set it now
            </Link>
          </div>
          <p className="mt-4 text-[0.78rem] text-brand-ink-soft">
            Check your email for a "Welcome to KidPulse" message with a link to set your password.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}