import { useState } from 'react';
import { whatsappLink } from '@/lib/contact';
import { MAX_GIFTS } from '@/lib/giftCard';

interface GuestCountProps {
  quantity: number;
  stock: number;
  unitPrice: number;
  productName: string;
  onChange: (quantity: number) => void;
}

function formatLKR(v: number): string {
  return `LKR ${v.toLocaleString('en-LK')}`;
}

/** How many guests, so how many gifts, with the running total. */
export function GuestCount({ quantity, stock, unitPrice, productName, onChange }: GuestCountProps) {
  const max = Math.min(stock, MAX_GIFTS);
  // What is being typed, so the box can be empty for a moment.
  const [typed, setTyped] = useState<string | null>(null);

  function handleType(value: string) {
    setTyped(value);
    const n = Math.floor(Number(value));
    if (n >= 1) onChange(Math.min(max, n));
  }

  const buttonClass =
    'h-10 w-10 rounded-[10px] border border-brand-line bg-white text-lg font-bold text-brand-indigo hover:border-brand-indigo disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div className="mb-5">
      <label
        htmlFor="guest-count"
        className="mb-2 block text-[0.78rem] font-bold uppercase tracking-[0.06em] text-brand-ink-soft"
      >
        Number of guests
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="One guest fewer"
          className={buttonClass}
          disabled={quantity <= 1}
          onClick={() => onChange(quantity - 1)}
        >
          −
        </button>
        <input
          id="guest-count"
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          value={typed ?? quantity}
          onChange={(e) => handleType(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={() => setTyped(null)}
          className="h-10 w-20 rounded-[10px] border border-brand-line bg-white text-center font-bold text-brand-ink focus:border-brand-indigo focus:outline-none"
        />
        <button
          type="button"
          aria-label="One guest more"
          className={buttonClass}
          disabled={quantity >= max}
          onClick={() => onChange(quantity + 1)}
        >
          +
        </button>
      </div>
      <p aria-live="polite" className="mt-2 text-[0.95rem] text-brand-ink">
        {quantity} {quantity === 1 ? 'guest' : 'guests'} × {formatLKR(unitPrice)} ={' '}
        <strong className="text-brand-indigo">{formatLKR(quantity * unitPrice)}</strong>
      </p>
      {quantity >= max && (
        <p className="mt-1 text-[0.82rem] text-brand-ink-soft">
          Need more than {max}?{' '}
          <a
            href={whatsappLink(`Hi, I'd like more than ${max} of ${productName} for a party.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-brand-indigo underline"
          >
            Ask on WhatsApp
          </a>
        </p>
      )}
    </div>
  );
}
