import { READY_MADE_MESSAGES } from '@/lib/giftCard';
import { GIFT_CARD_DESIGNS } from '@/lib/giftCardDesigns';
import { cn } from '@/lib/utils';
import { GiftCardPreview } from './GiftCardPreview';

interface GiftCardDesignPickerProps {
  value: string;
  onChange: (designId: string) => void;
}

/** Example wording for the samples; no date, so it never looks out of date. */
const SAMPLE = { childName: 'Senuri', age: 5, partyDate: '', message: READY_MADE_MESSAGES[0] };

/** Sample cards to choose a design from. */
export function GiftCardDesignPicker({ value, onChange }: GiftCardDesignPickerProps) {
  return (
    <div role="group" aria-label="Card design" className="grid grid-cols-2 gap-3">
      {GIFT_CARD_DESIGNS.map((design) => {
        const selected = design.id === value;
        return (
          <button
            key={design.id}
            type="button"
            aria-label={design.label}
            aria-pressed={selected}
            onClick={() => onChange(design.id)}
            className={cn(
              'rounded-[14px] border-2 bg-white p-1.5 transition-colors',
              selected ? 'border-brand-indigo' : 'border-brand-line hover:border-brand-indigo/50'
            )}
          >
            <GiftCardPreview card={{ ...SAMPLE, designId: design.id }} />
            <span
              className={cn(
                'mt-1.5 block text-[0.8rem] font-bold',
                selected ? 'text-brand-indigo' : 'text-brand-ink'
              )}
            >
              {selected && '✓ '}
              {design.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
