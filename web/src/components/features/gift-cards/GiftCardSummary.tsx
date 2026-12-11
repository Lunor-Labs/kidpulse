import { eventLine, senderLine } from '@/lib/giftCardDesigns';
import type { GiftCard } from '@/types/catalog';
import { GiftCardPreview } from './GiftCardPreview';

interface GiftCardSummaryProps {
  card: GiftCard;
}

/** Small picture of a thank-you card with its wording, for carts and orders. */
export function GiftCardSummary({ card }: GiftCardSummaryProps) {
  return (
    <div className="mt-2 flex items-center gap-3 rounded-[10px] bg-brand-cream/50 p-2">
      <GiftCardPreview card={card} className="w-28 shrink-0 rounded-[6px]" />
      <div className="min-w-0 text-[0.78rem] text-brand-ink-soft">
        <p className="break-words text-brand-ink">
          “{card.message}” {senderLine(card)}
        </p>
        <p className="break-words">{eventLine(card)}</p>
      </div>
    </div>
  );
}
