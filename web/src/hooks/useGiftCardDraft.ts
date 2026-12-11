'use client';

import { useState, useSyncExternalStore } from 'react';
import {
  EMPTY_GIFT_CARD,
  colomboToday,
  toGiftCard,
  validateGiftCard,
  type GiftCardDraft,
  type GiftCardErrors,
} from '@/lib/giftCard';
import type { GiftCard } from '@/types/catalog';

const noSubscription = () => () => {};
const getToday = () => colomboToday();
const getServerToday = () => '';

export interface GiftCardDraftState {
  draft: GiftCardDraft;
  /** Sri Lanka's date; empty while the page is rendered on the server. */
  today: string;
  confirmed: boolean;
  errors: GiftCardErrors;
  confirmError: string | null;
  update: (change: Partial<GiftCardDraft>) => void;
  setConfirmed: (confirmed: boolean) => void;
  /** The finished card, or null (and errors on screen) if something is missing. */
  submit: () => GiftCard | null;
  reset: () => void;
}

/** Holds the thank-you card a customer is designing on a product page. */
export function useGiftCardDraft(): GiftCardDraftState {
  const [draft, setDraft] = useState<GiftCardDraft>(EMPTY_GIFT_CARD);
  const [confirmed, setConfirmed] = useState(false);
  const [tried, setTried] = useState(false);
  // Product pages are cached, so the server's date may be days old.
  const today = useSyncExternalStore(noSubscription, getToday, getServerToday);

  return {
    draft,
    today,
    confirmed,
    errors: tried ? validateGiftCard(draft, today) : {},
    confirmError: tried && !confirmed ? 'Please check the spelling and tick this box' : null,
    update: (change) => {
      setDraft((prev) => ({ ...prev, ...change }));
      // Any edit needs a fresh look at the spelling.
      setConfirmed(false);
    },
    setConfirmed,
    submit: () => {
      setTried(true);
      const valid = Object.keys(validateGiftCard(draft, today)).length === 0;
      return valid && confirmed ? toGiftCard(draft) : null;
    },
    reset: () => {
      setDraft(EMPTY_GIFT_CARD);
      setConfirmed(false);
      setTried(false);
    },
  };
}
