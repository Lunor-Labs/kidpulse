import type { CartItem } from '@/stores/cartStore';
import type { Product } from '@/types/catalog';

export interface DeliveryProgress {
  /** How much more to spend for free delivery; 0 once reached. */
  gap: number;
  /** 0–100, for the progress bar. */
  percent: number;
  reached: boolean;
}

/** How close a subtotal (after discounts) is to free delivery. */
export function deliveryProgress(subtotalAfterDiscount: number, threshold: number): DeliveryProgress {
  if (threshold <= 0) return { gap: 0, percent: 100, reached: true };
  const gap = Math.max(0, Math.round((threshold - subtotalAfterDiscount) * 100) / 100);
  return {
    gap,
    percent: Math.min(100, Math.max(0, Math.round((subtotalAfterDiscount / threshold) * 100))),
    reached: gap === 0,
  };
}

/** A product that goes in the cart with one tap: no pack, option or thank-you card to choose. */
export function canQuickAdd(product: Product): boolean {
  return (
    product.stockQuantity > 0 &&
    (product.variants?.length ?? 0) === 0 &&
    product.hasMultiStageVariants !== true &&
    product.isPersonalizable !== true
  );
}

/**
 * Up to `max` products to suggest for reaching free delivery, leaving out what
 * is already in the cart: first the cheapest that close the gap on their own,
 * then the nearest below it. One-tap products come first at the same price.
 */
export function pickSuggestions(
  products: Product[],
  cartProductIds: Iterable<string>,
  gap: number,
  max = 3
): Product[] {
  const inCart = new Set(cartProductIds);
  const eligible = products.filter((p) => p.stockQuantity > 0 && p.price > 0 && !inCart.has(p.id));
  const quickFirst = (a: Product, b: Product) => Number(canQuickAdd(b)) - Number(canQuickAdd(a));
  const closers = eligible
    .filter((p) => p.price >= gap)
    .sort((a, b) => a.price - b.price || quickFirst(a, b));
  const below = eligible
    .filter((p) => p.price < gap)
    .sort((a, b) => b.price - a.price || quickFirst(a, b));
  return [...closers, ...below].slice(0, max);
}

/** Cart lines as the price preview needs them: packs and characters decide a kit's price. */
export function previewLines(items: CartItem[]) {
  return items.map((i) => ({
    productId: i.productId,
    variantId: i.variantId ?? null,
    stage1OptionId: i.stage1OptionId ?? null,
    stageSelections: i.stageSelections ?? null,
    quantity: i.quantity,
  }));
}
