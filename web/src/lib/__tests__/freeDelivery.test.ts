import { describe, expect, it } from 'vitest';
import { canQuickAdd, deliveryProgress, pickSuggestions } from '../freeDelivery';
import type { Product } from '@/types/catalog';

const p = (id: string, price: number, extra: Partial<Product> = {}) =>
  ({ id, name: id, slug: id, price, stockQuantity: 5, variants: [], images: [], ...extra }) as unknown as Product;

describe('deliveryProgress', () => {
  it('reports the gap and percentage below the threshold', () => {
    expect(deliveryProgress(3800, 5000)).toEqual({ gap: 1200, percent: 76, reached: false });
  });
  it('is reached at exactly the threshold and above', () => {
    expect(deliveryProgress(5000, 5000).reached).toBe(true);
    expect(deliveryProgress(5800, 5000)).toEqual({ gap: 0, percent: 100, reached: true });
  });
  it('treats a zero threshold as free for every order', () => {
    expect(deliveryProgress(100, 0).reached).toBe(true);
  });
});

describe('canQuickAdd', () => {
  it('allows only in-stock products with nothing to choose', () => {
    expect(canQuickAdd(p('roll', 1200))).toBe(true);
    expect(canQuickAdd(p('kit', 800, { hasMultiStageVariants: true }))).toBe(false);
    expect(canQuickAdd(p('gift', 500, { isPersonalizable: true }))).toBe(false);
    expect(canQuickAdd(p('sea', 2000, { variants: [{ id: 'v' }] } as Partial<Product>))).toBe(false);
    expect(canQuickAdd(p('out', 900, { stockQuantity: 0 }))).toBe(false);
  });
});

describe('pickSuggestions', () => {
  const catalogue = [
    p('pen', 2500),
    p('roll', 1200),
    p('theater', 1600, { variants: [{ id: 'v' }] } as Partial<Product>),
    p('kit', 800, { hasMultiStageVariants: true }),
    p('flexi', 250, { hasMultiStageVariants: true }),
    p('soldout', 1300, { stockQuantity: 0 }),
  ];

  it('puts the cheapest items that close the gap first', () => {
    expect(pickSuggestions(catalogue, [], 1200).map((x) => x.id)).toEqual(['roll', 'theater', 'pen']);
  });
  it('falls back to the nearest items below the gap', () => {
    expect(pickSuggestions(catalogue, [], 3000).map((x) => x.id)).toEqual(['pen', 'theater', 'roll']);
  });
  it('leaves out items already in the cart and sold-out items', () => {
    const ids = pickSuggestions(catalogue, ['roll'], 1200).map((x) => x.id);
    expect(ids).not.toContain('roll');
    expect(ids).not.toContain('soldout');
  });
  it('prefers a one-tap product at the same price', () => {
    const same = [p('options', 1200, { variants: [{ id: 'v' }] } as Partial<Product>), p('simple', 1200)];
    expect(pickSuggestions(same, [], 1000)[0].id).toBe('simple');
  });
});
