import { useEffect, useRef } from 'react';
import type { GiftCardDraftState } from '@/hooks/useGiftCardDraft';
import { whatsappLink } from '@/lib/contact';
import { GIFT_CARD_NOTICE_DAYS, isTooSoon } from '@/lib/giftCard';
import { formatPartyDate } from '@/lib/giftCardDesigns';
import { GiftCardFields } from './GiftCardFields';

interface GiftCardDialogProps {
  open: boolean;
  state: GiftCardDraftState;
  productName: string;
  /** For example "20 gifts · LKR 10,000". */
  orderSummary: string;
  onClose: () => void;
  onSubmit: () => void;
}

/** Pop-up that asks what to print on the thank-you cards, then adds the gifts to the cart. */
export function GiftCardDialog({
  open,
  state,
  productName,
  orderSummary,
  onClose,
  onSubmit,
}: GiftCardDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const { draft, today, confirmed, confirmError, setConfirmed } = state;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="gift-card-dialog-title"
      onClose={onClose}
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-[460px] overflow-y-auto rounded-[20px] bg-white p-5 backdrop:bg-brand-ink/60"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="gift-card-dialog-title" className="font-chewy text-[1.3rem] text-brand-indigo">
              Your thank-you cards
            </h2>
            <p className="text-[0.85rem] text-brand-ink-soft">{orderSummary}</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="h-9 w-9 shrink-0 rounded-full border border-brand-line font-bold text-brand-ink hover:bg-brand-cream"
          >
            ×
          </button>
        </div>

        <GiftCardFields state={state} />

        {isTooSoon(draft.partyDate, today) && (
          <p role="status" className="rounded-[12px] bg-brand-gold/20 p-3 text-[0.85rem] text-brand-ink">
            We need {GIFT_CARD_NOTICE_DAYS} days to print and deliver. Need them sooner?{' '}
            <a
              href={whatsappLink(
                `Hi, I'd like to order ${productName} for a party on ${formatPartyDate(draft.partyDate)}.`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-brand-indigo underline"
            >
              Ask on WhatsApp
            </a>
          </p>
        )}

        <div>
          <label className="flex cursor-pointer items-start gap-2 text-[0.88rem] font-semibold text-brand-ink">
            <input
              type="checkbox"
              className="mt-1"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            I&apos;ve checked the spelling
          </label>
          {confirmError && <p className="mt-1 text-[0.78rem] text-brand-berry">{confirmError}</p>}
        </div>

        <button
          type="submit"
          className="w-full rounded-[14px] bg-brand-indigo py-3.5 font-bold text-white hover:bg-brand-indigo/90"
        >
          🛒 Add to Cart
        </button>
      </form>
    </dialog>
  );
}
