import { z } from 'zod';
import { AppError } from './AppError';
import { GIFT_CARD_DESIGN_IDS, eventLine } from './giftCardDesigns';

/** Days we need between the order and the party to print, pack and deliver. */
export const GIFT_CARD_NOTICE_DAYS = 5;
/** Cards are designed for orders of at least this many gifts. */
export const GIFT_CARD_MIN_GIFTS = 10;
const MAX_DAYS_AHEAD = 365;

// The print font has English and Western European letters only. Anything else
// (Sinhala, Tamil, emoji) would come out blank, so it is refused up front.
const PRINTABLE = /^[\x20-\x7E\u00A1-\u00FF]*$/;

/** Phones type curly quotes and long dashes; swap them for ones the font has. */
function cleanCardText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\s+/g, ' ')
    .trim();
}

function cardText(max: number, label: string) {
  return z
    .string()
    .max(max * 2)
    .transform(cleanCardText)
    .refine((v) => v.length >= 1 && v.length <= max, `${label} must be 1 to ${max} characters`)
    .refine((v) => PRINTABLE.test(v), `${label} can only use English letters (no emoji)`);
}

export const giftCardSchema = z.object({
  designId: z.string().refine((id) => GIFT_CARD_DESIGN_IDS.includes(id), 'Unknown card design'),
  childName: cardText(24, 'Child name'),
  age: z.number().int().min(1).max(18).nullable(),
  partyDate: z.iso.date(),
  message: cardText(120, 'Card message'),
  /** Parent's WhatsApp, for questions about the order; not printed. Older orders have none. */
  whatsapp: z
    .string()
    .transform((v) => v.replace(/[\s\-()]/g, ''))
    .refine((v) => /^\+?\d{9,15}$/.test(v), 'Please enter a valid WhatsApp number')
    .nullable()
    .optional(),
});

export type GiftCard = z.infer<typeof giftCardSchema>;

function toUtcDay(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

/** Today's date in Sri Lanka, as YYYY-MM-DD. */
export function colomboToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function daysUntilParty(partyDate: string, now: Date): number {
  return Math.round((toUtcDay(partyDate) - toUtcDay(colomboToday(now))) / 86_400_000);
}

interface GiftCardLine {
  productName: string;
  isPersonalizable: boolean;
  quantity: number;
  giftCard: GiftCard | null;
}

/** Throws if any order line breaks a rule for personalised gifts. */
export function assertGiftCardRules(
  lines: GiftCardLine[],
  paymentMethod: string,
  now: Date = new Date()
): void {
  for (const { productName, isPersonalizable, quantity, giftCard } of lines) {
    // Smaller orders, or customers who skip the card, buy the gifts as they are.
    if (!giftCard) continue;
    if (!isPersonalizable) {
      throw new AppError(
        `"${productName}" no longer comes with a thank-you card. Please remove it and add it again`,
        400
      );
    }
    if (quantity < GIFT_CARD_MIN_GIFTS) {
      throw new AppError(
        `Thank-you cards come with ${GIFT_CARD_MIN_GIFTS} or more gifts. Please add more "${productName}", or remove it and add it again without a card`,
        400
      );
    }
    const days = daysUntilParty(giftCard.partyDate, now);
    if (days < GIFT_CARD_NOTICE_DAYS) {
      throw new AppError(
        `We need at least ${GIFT_CARD_NOTICE_DAYS} days before the party to make "${productName}". Please contact us on WhatsApp`,
        400
      );
    }
    if (days > MAX_DAYS_AHEAD) {
      throw new AppError(`Please check the party date for "${productName}"`, 400);
    }
    if (paymentMethod === 'COD') {
      throw new AppError(
        'Cash on delivery is not available for personalised gifts. Please choose bank transfer or card payment',
        400
      );
    }
  }
}

/** Reads a card back from the database; null for ordinary items. */
export function parseStoredGiftCard(value: unknown): GiftCard | null {
  const result = giftCardSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** The card's wording as short lines, for emails. */
export function giftCardSummary(card: GiftCard): string[] {
  return [
    `Thank-you card: "${card.message}" Love, ${card.childName}`,
    eventLine(card),
  ];
}
