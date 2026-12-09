'use client';

import { useState } from 'react';
import { MAX_PAYHERE_ATTEMPTS, submitPayHereForm } from '@/lib/payhere';
import { storefrontApi } from '@/lib/storefrontApi';

interface PayNowCardProps {
  orderNumber: string;
  total: string;
  attemptsUsed: number;
  token: string | null;
}

/** Shown on an unpaid card order so the customer can finish paying. */
export function PayNowCard({ orderNumber, total, attemptsUsed, token }: PayNowCardProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attemptsLeft = Math.max(0, MAX_PAYHERE_ATTEMPTS - attemptsUsed);

  async function handlePay() {
    setBusy(true);
    setError(null);
    try {
      const fields = await storefrontApi.startPayHere(orderNumber, token);
      submitPayHereForm(fields);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the payment');
      setBusy(false);
    }
  }

  return (
    <div className="rounded-[14px] border border-brand-gold-deep/40 bg-brand-gold/10 p-4">
      <h3 className="font-semibold text-brand-ink">This order is waiting for payment</h3>
      <p className="mt-1 text-[0.86rem] text-brand-ink-soft">
        Pay {total} by card to confirm it. We start packing once payment is received.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handlePay}
          disabled={busy}
          className="rounded-full bg-brand-indigo px-6 py-2.5 text-[0.9rem] font-semibold text-white hover:bg-brand-indigo/90 disabled:opacity-60"
        >
          {busy ? 'Opening PayHere…' : 'Pay now'}
        </button>
        <span className="text-[0.8rem] text-brand-ink-soft">
          {attemptsLeft === 1 ? 'Last payment attempt for this order' : `${attemptsLeft} attempts left`}
        </span>
      </div>
      {error && (
        <p className="mt-3 rounded-[10px] border border-brand-berry/30 bg-brand-berry/5 px-3 py-2 text-[0.84rem] text-brand-berry">
          {error}
        </p>
      )}
    </div>
  );
}
