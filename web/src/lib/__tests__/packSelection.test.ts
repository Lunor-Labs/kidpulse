import { describe, expect, it } from 'vitest';
import {
  defaultPackId,
  defaultQuantities,
  describeCharacters,
  quantitiesForPack,
  setCharacterQuantity,
  toStageSelections,
} from '../packSelection';

const opt = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  label: id[0].toUpperCase() + id.slice(1),
  stockQuantity: 10,
  sortOrder: 0,
  ...over,
});
const packs = {
  stageOrder: 0,
  options: [opt('three', { selectCount: 3, sortOrder: 2 }), opt('one', { selectCount: 1, sortOrder: 1 })],
};
const characters = {
  stageOrder: 1,
  options: [opt('lion', { sortOrder: 1 }), opt('owl', { sortOrder: 2, stockQuantity: 1 }), opt('cat', { sortOrder: 3, stockQuantity: 0 })],
};
const [lion, owl, cat] = characters.options;

describe('defaultPackId', () => {
  it('chooses the first pack in admin order', () => {
    expect(defaultPackId(packs, characters)).toBe('one');
  });

  it('chooses nothing when every character is sold out', () => {
    const soldOut = { ...characters, options: characters.options.map((o) => ({ ...o, stockQuantity: 0 })) };
    expect(defaultPackId(packs, soldOut)).toBeNull();
  });
});

describe('defaultQuantities', () => {
  it('chooses the first character in stock, in admin order', () => {
    expect(defaultQuantities(characters)).toEqual({ lion: 1 });
    const lionGone = { ...characters, options: characters.options.map((o) => (o.id === 'lion' ? { ...o, stockQuantity: 0 } : o)) };
    expect(defaultQuantities(lionGone)).toEqual({ owl: 1 });
  });

  it('chooses nothing when every character is sold out', () => {
    expect(defaultQuantities({ ...characters, options: [cat] })).toEqual({});
  });
});

describe('setCharacterQuantity', () => {
  it('swaps the choice in a one-character pack', () => {
    expect(setCharacterQuantity({ lion: 1 }, owl, 1, 1)).toEqual({ owl: 1 });
  });

  it('never goes past the pack size', () => {
    expect(setCharacterQuantity({ owl: 1 }, lion, 5, 3)).toEqual({ owl: 1, lion: 2 });
  });

  it('never goes past the character stock', () => {
    expect(setCharacterQuantity({}, owl, 2, 3)).toEqual({ owl: 1 });
    expect(setCharacterQuantity({}, cat, 1, 3)).toEqual({});
    expect(setCharacterQuantity({}, cat, 1, 1)).toEqual({});
  });

  it('drops a character taken back to zero', () => {
    expect(setCharacterQuantity({ lion: 1, owl: 1 }, lion, 0, 3)).toEqual({ owl: 1 });
  });
});

describe('quantitiesForPack', () => {
  it('keeps characters that still fit, and clears ones that do not', () => {
    expect(quantitiesForPack({ lion: 1 }, 3)).toEqual({ lion: 1 });
    expect(quantitiesForPack({ lion: 2, owl: 1 }, 1)).toEqual({});
  });
});

describe('cart line', () => {
  it('lists characters in display order with counts', () => {
    const selections = toStageSelections({ owl: 1, lion: 2 }, characters);
    expect(selections).toEqual([
      { optionId: 'lion', quantity: 2 },
      { optionId: 'owl', quantity: 1 },
    ]);
    expect(describeCharacters(selections, characters)).toBe('Lion ×2, Owl');
  });
});
