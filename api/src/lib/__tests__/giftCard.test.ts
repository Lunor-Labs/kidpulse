import { assertGiftCardRules, daysUntilParty, giftCardSchema, parseStoredGiftCard } from '../giftCard';

const CARD = {
  designId: 'sea',
  childName: 'Senuri',
  age: 5,
  partyDate: '2026-12-20',
  message: 'Thank you!',
};
const NOW = new Date('2026-12-11T06:00:00Z');
const line = (over: object = {}) => ({
  productName: 'Return Gifts',
  isPersonalizable: true,
  giftCard: CARD,
  ...over,
});

describe('giftCardSchema', () => {
  it('cleans up what phones type', () => {
    const card = giftCardSchema.parse({ ...CARD, message: '  You\u2019re   great ' });
    expect(card.message).toBe("You're great");
  });

  it.each([
    ['unknown design', { designId: 'nope' }],
    ['blank name', { childName: '   ' }],
    ['long name', { childName: 'x'.repeat(25) }],
    ['Sinhala name', { childName: 'සෙනුරි' }],
    ['emoji', { message: 'Yay 🎉' }],
    ['long message', { message: 'x'.repeat(121) }],
    ['impossible date', { partyDate: '2026-02-31' }],
    ['age 0', { age: 0 }],
  ])('refuses %s', (_name, change) => {
    expect(giftCardSchema.safeParse({ ...CARD, ...change }).success).toBe(false);
  });

  it('treats a missing stored card as none', () => {
    expect(parseStoredGiftCard(null)).toBeNull();
    expect(parseStoredGiftCard(CARD)).toEqual(CARD);
  });
});

describe('assertGiftCardRules', () => {
  const check = (over: object, method = 'BANK_TRANSFER') => () =>
    assertGiftCardRules([line(over)], method, NOW);

  it('accepts a paid-in-advance card with enough notice', () => {
    expect(check({})).not.toThrow();
    expect(check({}, 'PAYHERE')).not.toThrow();
  });

  it('refuses cash on delivery, but only for personalised gifts', () => {
    expect(check({}, 'COD')).toThrow(/Cash on delivery/);
    expect(check({ isPersonalizable: false, giftCard: null }, 'COD')).not.toThrow();
  });

  it('needs five clear days', () => {
    expect(check({ giftCard: { ...CARD, partyDate: '2026-12-15' } })).toThrow(/5 days/);
    expect(check({ giftCard: { ...CARD, partyDate: '2026-12-16' } })).not.toThrow();
  });

  it('refuses a party more than a year away', () => {
    expect(check({ giftCard: { ...CARD, partyDate: '2036-12-20' } })).toThrow(/party date/);
  });

  it('needs a card exactly when the product has one', () => {
    expect(check({ giftCard: null })).toThrow(/add it again/);
    expect(check({ isPersonalizable: false })).toThrow(/no longer comes/);
  });

  it('counts days in Sri Lanka time', () => {
    // 20:00 UTC on the 11th is already the 12th in Colombo.
    expect(daysUntilParty('2026-12-16', new Date('2026-12-11T20:00:00Z'))).toBe(4);
  });
});
