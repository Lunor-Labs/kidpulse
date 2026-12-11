import { eventLine, senderLine } from '@/lib/giftCardDesigns';
import type { GiftCard } from '@/types/catalog';

interface GiftCardSummaryProps {
  card: GiftCard;
}

/** A thank-you card's wording, for carts and orders. */
export function GiftCardSummary({ card }: GiftCardSummaryProps) {
  return (
    <div className="mt-2 rounded-[10px] bg-brand-cream/50 p-2.5 text-[0.78rem] text-brand-ink-soft">
      <p className="font-bold text-brand-indigo">Thank-you card</p>
      <p className="break-words text-brand-ink">
        “{card.message}” {senderLine(card)}
      </p>
      <p className="break-words">{eventLine(card)}</p>
    </div>
  );
}
