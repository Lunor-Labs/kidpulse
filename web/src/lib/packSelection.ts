import type { StageSelection } from '@/stores/cartStore';

/** The pieces of a multi-stage product these rules need. */
export interface PackOption {
  id: string;
  label: string;
  selectCount?: number | null;
  priceOverride?: number | null;
  stockQuantity: number;
  sortOrder: number;
}

export interface PackStage {
  stageOrder: number;
  options: PackOption[];
}

/** Characters chosen so far, by character option id. */
export type CharacterQuantities = Record<string, number>;

export function packStages<S extends PackStage>(stages: S[]): { packs: S | null; characters: S | null } {
  return {
    packs: stages.find((s) => s.stageOrder === 0) ?? null,
    characters: stages.find((s) => s.stageOrder === 1) ?? null,
  };
}

/** Options in the order staff arranged them in the admin. */
export function inAdminOrder<O extends PackOption>(options: O[]): O[] {
  return [...options].sort((a, b) => a.sortOrder - b.sortOrder);
}

/** How many characters a pack holds. */
export function packSize(pack: PackOption | null | undefined): number {
  return Math.max(1, pack?.selectCount ?? 1);
}

/** Packs are filled from one shared set of characters, so they sell out together. */
export function anyCharacterInStock(characters: PackStage | null): boolean {
  return (characters?.options ?? []).some((o) => o.stockQuantity > 0);
}

/** The pack shown as chosen when the page opens: the first one in admin order. */
export function defaultPackId(packs: PackStage | null, characters: PackStage | null): string | null {
  if (!packs || !anyCharacterInStock(characters)) return null;
  return inAdminOrder(packs.options)[0]?.id ?? null;
}

/** The characters chosen when the page opens: the first one in stock, in admin order. */
export function defaultQuantities(characters: PackStage | null): CharacterQuantities {
  const first = inAdminOrder(characters?.options ?? []).find((o) => o.stockQuantity > 0);
  return first ? { [first.id]: 1 } : {};
}

export function totalChosen(quantities: CharacterQuantities): number {
  return Object.values(quantities).reduce((sum, n) => sum + n, 0);
}

/**
 * Sets how many of one character are in the pack, kept within the pack's size
 * and the character's stock. A one-character pack swaps the choice instead.
 */
export function setCharacterQuantity(
  quantities: CharacterQuantities,
  character: PackOption,
  wanted: number,
  size: number
): CharacterQuantities {
  if (size === 1) return wanted > 0 && character.stockQuantity > 0 ? { [character.id]: 1 } : {};
  const others = totalChosen(quantities) - (quantities[character.id] ?? 0);
  const quantity = Math.max(0, Math.min(wanted, size - others, character.stockQuantity));
  const next = { ...quantities };
  if (quantity === 0) delete next[character.id];
  else next[character.id] = quantity;
  return next;
}

/** Keeps the characters already chosen when the shopper switches to a pack they still fit. */
export function quantitiesForPack(quantities: CharacterQuantities, size: number): CharacterQuantities {
  return totalChosen(quantities) <= size ? quantities : {};
}

/** The pack as the cart stores it, in the order the characters are shown. */
export function toStageSelections(
  quantities: CharacterQuantities,
  characters: PackStage
): StageSelection[] {
  return inAdminOrder(characters.options)
    .filter((o) => (quantities[o.id] ?? 0) > 0)
    .map((o) => ({ optionId: o.id, quantity: quantities[o.id] }));
}

/** "Lion, Giraffe ×2": the characters in a pack, for the cart line. */
export function describeCharacters(selections: StageSelection[], characters: PackStage): string {
  return selections
    .map((sel) => {
      const label = characters.options.find((o) => o.id === sel.optionId)?.label ?? sel.optionId;
      return sel.quantity > 1 ? `${label} ×${sel.quantity}` : label;
    })
    .join(', ');
}
