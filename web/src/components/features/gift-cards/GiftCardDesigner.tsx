import type { GiftCardDraftState } from '@/hooks/useGiftCardDraft';
import { whatsappLink } from '@/lib/contact';
import { GIFT_CARD_NOTICE_DAYS, isTooSoon } from '@/lib/giftCard';
import { formatPartyDate } from '@/lib/giftCardDesigns';
import { GiftCardDesignPicker } from './GiftCardDesignPicker';
import { GiftCardFields } from './GiftCardFields';

interface GiftCardDesignerProps {
  state: GiftCardDraftState;
  productName: string;
}

/** Lets the customer design the thank-you card that goes with their return gifts. */
export function GiftCardDesigner({ state, productName }: GiftCardDesignerProps) {
  const { draft, today, confirmed, confirmError, update, setConfirmed } = state;

  return (
    <section
      aria-labelledby="gift-card-title"
      className="mb-5 space-y-4 rounded-[16px] border border-brand-line bg-brand-cream/40 p-4"
    >
      <div>
        <h2
          id="gift-card-title"
          className="scroll-mt-28 font-chewy text-[1.2rem] text-brand-indigo"
        >
          Design your thank-you card
        </h2>
        <p className="text-[0.82rem] text-brand-ink-soft">
          We print one for every gift. Choose a sample, then tell us what to write.
        </p>
      </div>

      <GiftCardDesignPicker value={draft.designId} onChange={(designId) => update({ designId })} />
      <GiftCardFields state={state} />

      {isTooSoon(draft.partyDate, today) && (
        <div role="status" className="rounded-[12px] bg-brand-gold/20 p-3 text-[0.85rem] text-brand-ink">
          <p>
            We need at least {GIFT_CARD_NOTICE_DAYS} days to print and deliver your gifts. Need them
            sooner? Message us and we&apos;ll see what we can do.
          </p>
          <a
            href={whatsappLink(
              `Hi, I'd like to order ${productName} for a party on ${formatPartyDate(draft.partyDate)}.`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block rounded-full bg-brand-indigo px-4 py-2 font-bold text-white hover:bg-brand-indigo/90"
          >
            Ask on WhatsApp
          </a>
        </div>
      )}

      <div>
        <label className="flex cursor-pointer items-start gap-2 text-[0.88rem] font-semibold text-brand-ink">
          <input
            type="checkbox"
            className="mt-1"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          I&apos;ve checked the spelling. Please print these details on my cards.
        </label>
        {confirmError && <p className="mt-1 text-[0.78rem] text-brand-berry">{confirmError}</p>}
      </div>
    </section>
  );
}
