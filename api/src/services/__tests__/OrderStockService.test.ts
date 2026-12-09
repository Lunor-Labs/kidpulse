import { returnOrderStock, stageStockFromName } from '../OrderStockService';

const lion = { id: 'lion', label: 'Lion' };
const giraffe = { id: 'giraffe', label: 'Giraffe' };

describe('stageStockFromName (orders placed before stock was recorded)', () => {
  it('reads each character count from the item name', () => {
    const name = 'DIY 3D Character Painting Kit (5 Character Kit — Lion ×1, Giraffe ×2)';
    expect(stageStockFromName(name, [lion, giraffe])).toEqual({
      entries: [
        { optionId: 'lion', quantity: 1 },
        { optionId: 'giraffe', quantity: 2 },
      ],
      unreadable: [],
    });
  });

  it('lists characters it cannot find instead of guessing', () => {
    const name = 'Kit (5 Character Kit — Lion ×1)';
    expect(stageStockFromName(name, [lion, giraffe])).toEqual({
      entries: [{ optionId: 'lion', quantity: 1 }],
      unreadable: ['Giraffe'],
    });
  });

  it('reports everything unreadable when the name has no character list', () => {
    expect(stageStockFromName('Plain name', [lion]).unreadable).toEqual(['Lion']);
  });
});

/** A fake transaction recording every stock change. */
function fakeTx(order: unknown, stageOptions: Array<{ id: string; label: string }> = []) {
  const calls: Array<[string, unknown]> = [];
  const rec = (name: string) =>
    jest.fn(async (args: unknown) => {
      calls.push([name, args]);
      return { count: 1 };
    });
  const tx = {
    order: { findUnique: jest.fn().mockResolvedValue(order), update: rec('order.update') },
    product: { update: rec('product.update') },
    productVariant: {
      update: rec('variant.update'),
      aggregate: jest.fn().mockResolvedValue({ _sum: { stockQuantity: 9 } }),
    },
    variantStageOption: {
      updateMany: rec('stage.updateMany'),
      findMany: jest.fn().mockResolvedValue(stageOptions),
    },
  };
  return { tx, calls };
}

const item = (over: Record<string, unknown>) => ({
  name: 'Item',
  productId: 'p1',
  variantId: null,
  quantity: 2,
  stageOptionIds: [],
  stageStockTaken: null,
  ...over,
});

describe('returnOrderStock', () => {
  it('returns plain, variant and recorded character stock, then marks the order', async () => {
    const { tx, calls } = fakeTx({
      stockReturnedAt: null,
      items: [
        item({}),
        item({ productId: 'p2', variantId: 'v1', quantity: 1 }),
        item({
          productId: 'p3',
          stageOptionIds: ['lion'],
          stageStockTaken: [{ optionId: 'lion', quantity: 4 }],
        }),
      ],
    });

    const note = await returnOrderStock(tx as never, 'o1', 'PENDING');

    expect(note).toBe('Stock returned');
    expect(calls).toContainEqual([
      'product.update',
      { where: { id: 'p1' }, data: { stockQuantity: { increment: 2 } } },
    ]);
    expect(calls).toContainEqual([
      'variant.update',
      { where: { id: 'v1' }, data: { stockQuantity: { increment: 1 } } },
    ]);
    expect(calls).toContainEqual([
      'stage.updateMany',
      { where: { id: 'lion' }, data: { stockQuantity: { increment: 4 } } },
    ]);
    // variant product resynced to the sum of its variants
    expect(calls).toContainEqual(['product.update', { where: { id: 'p2' }, data: { stockQuantity: 9 } }]);
    expect(calls.some(([n]) => n === 'order.update')).toBe(true);
  });

  it('reads character counts from the name for older orders', async () => {
    const { tx, calls } = fakeTx(
      {
        stockReturnedAt: null,
        items: [item({ name: 'Kit (Pack — Lion ×1, Giraffe ×1)', stageOptionIds: ['lion', 'giraffe'] })],
      },
      [lion, giraffe]
    );
    const note = await returnOrderStock(tx as never, 'o1', 'PENDING_PAYMENT');
    expect(note).toBe('Stock returned');
    expect(calls.filter(([n]) => n === 'stage.updateMany')).toHaveLength(2);
  });

  it('does not return stock twice', async () => {
    const { tx, calls } = fakeTx({ stockReturnedAt: new Date(), items: [item({})] });
    expect(await returnOrderStock(tx as never, 'o1', 'PENDING')).toMatch(/already returned/);
    expect(calls).toHaveLength(0);
  });

  it('leaves stock alone for an order cancelled after shipping', async () => {
    const { tx, calls } = fakeTx({ stockReturnedAt: null, items: [item({})] });
    expect(await returnOrderStock(tx as never, 'o1', 'SHIPPED')).toMatch(/had shipped/);
    expect(calls).toHaveLength(0);
  });
});
