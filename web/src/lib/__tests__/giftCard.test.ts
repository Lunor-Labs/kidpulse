import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { useCartStore } from '@/stores/cartStore';
import { EMPTY_GIFT_CARD, isTooSoon, toGiftCard, validateGiftCard } from '../giftCard';
import { customerWhatsappLink } from '../contact';
import { eventLine } from '../giftCardDesigns';

const TODAY = '2026-12-11';
const GOOD = {
  ...EMPTY_GIFT_CARD,
  childName: 'Senuri',
  partyDate: '2026-12-20',
  whatsapp: '077 123 4567',
};

describe('gift card designs', () => {
  it('are the same file the API prints from', () => {
    const read = (path: string) =>
      readFileSync(resolve(process.cwd(), path), 'utf8').replace(/\r\n/g, '\n');
    expect(read('src/lib/giftCardDesigns.ts')).toBe(read('../api/src/lib/giftCardDesigns.ts'));
  });

  it('words the party line', () => {
    const card = { childName: 'Senuri', partyDate: '2026-12-20' };
    expect(eventLine({ ...card, age: 3 })).toBe("Senuri's 3rd birthday · 20 Dec 2026");
    expect(eventLine({ ...card, age: 11 })).toBe("Senuri's 11th birthday · 20 Dec 2026");
    expect(eventLine({ ...card, age: null })).toBe("Senuri's party · 20 Dec 2026");
  });
});

describe('validateGiftCard', () => {
  it('accepts a complete card', () => {
    expect(validateGiftCard(GOOD, TODAY)).toEqual({});
  });

  it('needs a name and a date', () => {
    expect(Object.keys(validateGiftCard(EMPTY_GIFT_CARD, TODAY))).toEqual([
      'childName',
      'whatsapp',
      'partyDate',
    ]);
  });

  it('needs five days before the party', () => {
    expect(validateGiftCard({ ...GOOD, partyDate: '2026-12-15' }, TODAY).partyDate).toMatch(/5 days/);
    expect(validateGiftCard({ ...GOOD, partyDate: '2026-12-16' }, TODAY)).toEqual({});
    expect(isTooSoon('2026-12-15', TODAY)).toBe(true);
    expect(isTooSoon('2026-12-16', TODAY)).toBe(false);
  });

  it('refuses letters and emoji the printer font lacks, but fixes phone quotes', () => {
    expect(validateGiftCard({ ...GOOD, childName: 'සෙනුරි' }, TODAY).childName).toMatch(/English/);
    expect(validateGiftCard({ ...GOOD, message: 'Yay 🎉' }, TODAY).message).toMatch(/English/);
    const curly = { ...GOOD, message: 'You\u2019re the best \u2013 thanks\u2026' };
    expect(validateGiftCard(curly, TODAY)).toEqual({});
    expect(toGiftCard(curly).message).toBe("You're the best - thanks...");
  });

  it('checks the WhatsApp number', () => {
    expect(validateGiftCard({ ...GOOD, whatsapp: '12345' }, TODAY).whatsapp).toBeDefined();
    expect(validateGiftCard({ ...GOOD, whatsapp: '+44 7700 900123' }, TODAY)).toEqual({});
    expect(toGiftCard(GOOD).whatsapp).toBe('0771234567');
  });

  it('refuses odd ages', () => {
    expect(validateGiftCard({ ...GOOD, age: '0' }, TODAY).age).toBeDefined();
    expect(validateGiftCard({ ...GOOD, age: '2.5' }, TODAY).age).toBeDefined();
  });
});

describe('customerWhatsappLink', () => {
  it('adds the Sri Lanka code to local numbers', () => {
    expect(customerWhatsappLink('0771234567')).toBe('https://wa.me/94771234567');
    expect(customerWhatsappLink('+447700900123')).toBe('https://wa.me/447700900123');
  });
});

describe('cart lines with cards', () => {
  beforeEach(() => useCartStore.setState({ items: [] }));

  it('merges the same card and separates different ones', () => {
    const item = { productId: 'p', name: 'Gift', price: 500, imageUrl: null, shippingCost: null };
    const { addItem } = useCartStore.getState();
    addItem({ ...item, giftCard: toGiftCard(GOOD) }, 10);
    addItem({ ...item, giftCard: toGiftCard(GOOD) }, 5);
    addItem({ ...item, giftCard: toGiftCard({ ...GOOD, childName: 'Dineth' }) }, 3);
    addItem(item, 1);
    expect(useCartStore.getState().items.map((i) => i.quantity)).toEqual([15, 3, 1]);
  });
});
