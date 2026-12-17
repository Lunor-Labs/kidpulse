import type { Prisma } from '@prisma/client';

/** Character stock taken for one order line: option id and units. */
export interface StageStockEntry {
  optionId: string;
  quantity: number;
}

type Tx = Prisma.TransactionClient;

/** One order line, as far as stock is concerned. */
export interface StockLine {
  productId: string;
  variantId: string | null;
  quantity: number;
  stageSelections?: Array<{ optionId: string; quantity: number }> | null;
  /** Character stock this line takes: per-pack count × packs. */
  stageStockTaken?: StageStockEntry[] | null;
}

/**
 * Takes a new order's items out of stock, inside the caller's transaction:
 * the variant, the plain product, or each character of a multi-stage pack.
 * Used by website checkout and by orders staff add by hand; returnOrderStock
 * reverses it.
 */
export async function takeOrderStock(tx: Tx, lines: StockLine[]): Promise<void> {
  const productsWithVariantLines = new Set<string>();
  for (const line of lines) {
    if (line.variantId) {
      await tx.productVariant.update({
        where: { id: line.variantId },
        data: { stockQuantity: { decrement: line.quantity } },
      });
      productsWithVariantLines.add(line.productId);
    } else if (!line.stageSelections?.length) {
      await tx.product.update({
        where: { id: line.productId },
        data: { stockQuantity: { decrement: line.quantity } },
      });
    }
  }

  // A product with variants shows the sum of its variants' stock.
  for (const productId of productsWithVariantLines) {
    const agg = await tx.productVariant.aggregate({
      where: { productId, deletedAt: null, isActive: true },
      _sum: { stockQuantity: true },
    });
    await tx.product.update({
      where: { id: productId },
      data: { stockQuantity: agg._sum.stockQuantity ?? 0 },
    });
  }

  for (const line of lines) {
    for (const taken of line.stageStockTaken ?? []) {
      await tx.variantStageOption.update({
        where: { id: taken.optionId },
        data: { stockQuantity: { decrement: taken.quantity } },
      });
    }
  }
}

/** Statuses an order can be cancelled from without its stock coming back. */
const SHIPPED_STATUSES = ['SHIPPED', 'DELIVERED'];

export function isStageStockList(value: unknown): value is StageStockEntry[] {
  return (
    Array.isArray(value) &&
    value.every(
      (e) =>
        e !== null &&
        typeof e === 'object' &&
        typeof (e as StageStockEntry).optionId === 'string' &&
        Number.isInteger((e as StageStockEntry).quantity) &&
        (e as StageStockEntry).quantity > 0
    )
  );
}

/**
 * Orders placed before character stock was recorded only keep the chosen
 * option ids plus a name like "Kit (5 Character Kit — Lion ×1, Giraffe ×2)".
 * Reads the per-character counts back from that name. Characters it cannot
 * match are listed in `unreadable` instead of guessed.
 *
 * Those orders took each character's count once regardless of how many packs
 * were bought, so the counts read here are exactly what was taken.
 */
export function stageStockFromName(
  itemName: string,
  options: Array<{ id: string; label: string }>
): { entries: StageStockEntry[]; unreadable: string[] } {
  const inner = itemName.match(/\((.+)\)\s*$/)?.[1];
  const dash = inner?.indexOf(' — ') ?? -1;
  if (!inner || dash === -1) {
    return { entries: [], unreadable: options.map((o) => o.label) };
  }

  const counts = new Map<string, number>();
  for (const part of inner.slice(dash + 3).split(', ')) {
    const m = part.match(/^(.+) ×(\d+)$/);
    if (m) counts.set(m[1].trim(), Number(m[2]));
  }

  const entries: StageStockEntry[] = [];
  const unreadable: string[] = [];
  for (const option of options) {
    const quantity = counts.get(option.label.trim());
    if (quantity && quantity > 0) entries.push({ optionId: option.id, quantity });
    else unreadable.push(option.label);
  }
  return { entries, unreadable };
}

/**
 * Puts a cancelled order's items back in stock, inside the caller's
 * transaction. Reverses exactly what checkout took: variant, plain product or
 * per-character stock. Returns a short note for the order history.
 *
 * Does nothing (and says so) if stock was already returned, or if the order
 * had shipped: that parcel is with the courier and is restocked by hand only
 * if it actually comes back.
 */
export async function returnOrderStock(tx: Tx, orderId: string, fromStatus: string): Promise<string> {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      stockReturnedAt: true,
      items: {
        select: {
          name: true,
          productId: true,
          variantId: true,
          quantity: true,
          stageOptionIds: true,
          stageStockTaken: true,
        },
      },
    },
  });
  if (!order) return '';
  if (order.stockReturnedAt) return 'Stock was already returned earlier';
  if (SHIPPED_STATUSES.includes(fromStatus)) {
    return 'Stock not returned: the order had shipped. Adjust stock by hand if the parcel comes back.';
  }

  const variantProducts = new Set<string>();
  const unreadable: string[] = [];

  for (const item of order.items) {
    if (item.variantId) {
      await tx.productVariant.update({
        where: { id: item.variantId },
        data: { stockQuantity: { increment: item.quantity } },
      });
      variantProducts.add(item.productId);
      continue;
    }

    if (item.stageOptionIds.length > 0 || item.stageStockTaken) {
      let entries: StageStockEntry[];
      if (isStageStockList(item.stageStockTaken)) {
        entries = item.stageStockTaken;
      } else {
        const options = await tx.variantStageOption.findMany({
          where: { id: { in: item.stageOptionIds } },
          select: { id: true, label: true },
        });
        const parsed = stageStockFromName(item.name, options);
        entries = parsed.entries;
        unreadable.push(...parsed.unreadable);
        if (options.length < item.stageOptionIds.length) unreadable.push('a character since deleted');
      }
      for (const e of entries) {
        // updateMany: a character deleted since the order is skipped rather
        // than failing the whole cancellation.
        const { count } = await tx.variantStageOption.updateMany({
          where: { id: e.optionId },
          data: { stockQuantity: { increment: e.quantity } },
        });
        if (count === 0) unreadable.push('a character since deleted');
      }
      continue;
    }

    await tx.product.update({
      where: { id: item.productId },
      data: { stockQuantity: { increment: item.quantity } },
    });
  }

  // Same rule as checkout: a variant product's stock is the sum of its active variants.
  for (const productId of variantProducts) {
    const agg = await tx.productVariant.aggregate({
      where: { productId, deletedAt: null, isActive: true },
      _sum: { stockQuantity: true },
    });
    await tx.product.update({
      where: { id: productId },
      data: { stockQuantity: agg._sum.stockQuantity ?? 0 },
    });
  }

  await tx.order.update({ where: { id: orderId }, data: { stockReturnedAt: new Date() } });

  const skipped = [...new Set(unreadable)];
  return skipped.length
    ? `Stock returned, except these characters (adjust by hand): ${skipped.join(', ')}`
    : 'Stock returned';
}
