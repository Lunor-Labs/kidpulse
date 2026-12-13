import type { GiftCard } from '@/types/catalog';
import { GIFT_CARD_DESIGNS } from './giftCardDesigns';

/** Days we need before the party. The API enforces the same number. */
export const GIFT_CARD_NOTICE_DAYS = 5;
/** Cards are designed for orders of at least this many gifts. The API checks the same. */
export const GIFT_CARD_MIN_GIFTS = 10;
const MAX_DAYS_AHEAD = 365;
export const MAX_NAME_LENGTH = 24;
export const MAX_MESSAGE_LENGTH = 120;
/** Most gifts one online order can hold; bigger parties are arranged on WhatsApp. */
export const MAX_GIFTS = 99;

/** What the customer has typed so far. */
export interface GiftCardDraft {
  designId: string;
  childName: string;
  age: string;
  partyDate: string;
  message: string;
  whatsapp: string;
}

export const READY_MADE_MESSAGES = [
  'Thank you for making my day special!',
  'Thanks for coming to my party!',
  'Thanks for celebrating with me. Have fun painting!',
  'You made my birthday magical!',
];

export const EMPTY_GIFT_CARD: GiftCardDraft = {
  designId: GIFT_CARD_DESIGNS[0].id,
  childName: '',
  age: '',
  partyDate: '',
  message: READY_MADE_MESSAGES[0],
  whatsapp: '',
};

/** Phone number with spaces, dashes and brackets taken out. */
export function cleanPhone(value: string): string {
  return value.replace(/[\s\-()]/g, '');
}

/** Sri Lankan numbers like 0771234567, or international ones like +447700900123. */
const PHONE = /^\+?\d{9,15}$/;

// The print font has English and Western European letters only.
const PRINTABLE = /^[\x20-\x7E\u00A1-\u00FF]*$/;

/** Phones type curly quotes and long dashes; swap them for ones the font has. */
export function cleanCardText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Today's date in Sri Lanka, as YYYY-MM-DD. */
export function colomboToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function daysUntilParty(partyDate: string, today: string): number {
  return Math.round(
    (Date.parse(`${partyDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000
  );
}

export function isTooSoon(partyDate: string, today: string): boolean {
  return partyDate !== '' && daysUntilParty(partyDate, today) < GIFT_CARD_NOTICE_DAYS;
}

export type GiftCardErrors = Partial<Record<keyof GiftCardDraft, string>>;

function textError(value: string, max: number, missing: string): string | undefined {
  const text = cleanCardText(value);
  if (!text) return missing;
  if (!PRINTABLE.test(text)) return 'Please use English letters only, without emoji';
  if (text.length > max) return `Please keep it to ${max} characters`;
  return undefined;
}

export function validateGiftCard(draft: GiftCardDraft, today: string): GiftCardErrors {
  const errors: GiftCardErrors = {};
  const name = textError(draft.childName, MAX_NAME_LENGTH, "Please enter the child's name");
  if (name) errors.childName = name;
  const message = textError(draft.message, MAX_MESSAGE_LENGTH, 'Please write a message');
  if (message) errors.message = message;

  if (!draft.whatsapp.trim()) errors.whatsapp = 'Please enter your WhatsApp number';
  else if (!PHONE.test(cleanPhone(draft.whatsapp))) {
    errors.whatsapp = 'Please enter a valid number, e.g. 0771234567';
  }

  if (draft.age !== '') {
    const age = Number(draft.age);
    if (!Number.isInteger(age) || age < 1 || age > 18) errors.age = 'Enter an age from 1 to 18';
  }
  if (!draft.partyDate) {
    errors.partyDate = 'Please choose the party date';
  } else {
    const days = daysUntilParty(draft.partyDate, today);
    if (days < 0) errors.partyDate = 'This date has passed';
    else if (days < GIFT_CARD_NOTICE_DAYS) {
      errors.partyDate = `We need at least ${GIFT_CARD_NOTICE_DAYS} days before the party`;
    } else if (!(days <= MAX_DAYS_AHEAD)) {
      errors.partyDate = 'Please choose a date within the next year';
    }
  }
  return errors;
}

export function toGiftCard(draft: GiftCardDraft): GiftCard {
  return {
    designId: draft.designId,
    childName: cleanCardText(draft.childName),
    age: draft.age === '' ? null : Number(draft.age),
    partyDate: draft.partyDate,
    message: cleanCardText(draft.message),
    whatsapp: cleanPhone(draft.whatsapp),
  };
}

export function sameGiftCard(a: GiftCard | null | undefined, b: GiftCard | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  return (
    a.designId === b.designId &&
    a.childName === b.childName &&
    a.age === b.age &&
    a.partyDate === b.partyDate &&
    a.message === b.message &&
    (a.whatsapp ?? null) === (b.whatsapp ?? null)
  );
}
