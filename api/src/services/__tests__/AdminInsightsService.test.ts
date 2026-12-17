import {
  bucketKey,
  bucketKeys,
  filterAndSortProducts,
  resolveRange,
  type ProductBreakdownRow,
} from '../AdminInsightsService';

// 17 Dec 2026, 02:00 in Colombo (20:30 UTC on the 16th).
const NOW = new Date('2026-12-16T20:30:00Z');

describe('resolveRange', () => {
  it('counts days in Colombo time, today included', () => {
    const r = resolveRange('7d', NOW, null);
    // 11 Dec 00:00 Colombo = 10 Dec 18:30 UTC.
    expect(r.from.toISOString()).toBe('2026-12-10T18:30:00.000Z');
    expect(r.bucket).toBe('day');
    expect(r.previous?.to).toEqual(r.from);
    expect(r.previous!.to.getTime() - r.previous!.from.getTime()).toBe(
      NOW.getTime() - r.from.getTime(),
    );
  });

  it('starts 12 months at the first of the month, bucketed by month', () => {
    const r = resolveRange('12m', NOW, null);
    expect(r.from.toISOString()).toBe('2025-12-31T18:30:00.000Z'); // 1 Jan 2026, Colombo
    expect(r.bucket).toBe('month');
  });

  it('runs "all" from the first order, with no comparison', () => {
    const r = resolveRange('all', NOW, new Date('2026-11-20T10:00:00Z'));
    expect(r.previous).toBeNull();
    expect(r.bucket).toBe('day');
    expect(resolveRange('all', NOW, new Date('2025-01-01T00:00:00Z')).bucket).toBe('month');
  });
});

describe('buckets', () => {
  it('puts late-evening UTC orders on the next Colombo day', () => {
    expect(bucketKey(NOW, 'day')).toBe('2026-12-17');
    expect(bucketKey(NOW, 'month')).toBe('2026-12-01');
    expect(bucketKey(NOW, 'week')).toBe('2026-12-14'); // Monday
  });

  it('lists every bucket, quiet ones included', () => {
    const r = resolveRange('7d', NOW, null);
    expect(bucketKeys(r.from, r.to, 'day')).toEqual([
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
    ]);
    const m = resolveRange('12m', NOW, null);
    const months = bucketKeys(m.from, m.to, 'month');
    expect(months).toHaveLength(12);
    expect(months[0]).toBe('2026-01-01');
    expect(months[11]).toBe('2026-12-01');
  });
});

describe('filterAndSortProducts', () => {
  const row = (name: string, revenue: number, categoryId = 'c1'): ProductBreakdownRow => ({
    productId: name,
    name,
    slug: name,
    categoryId,
    categoryName: categoryId,
    imageUrl: null,
    isActive: true,
    stock: 5,
    lowStockAlert: 5,
    units: 1,
    revenue,
    orders: 1,
    cardOrders: 0,
    share: 0,
  });
  const rows = [row('Bee Kit', 500), row('Art Set', 500), row('Clay Box', 900, 'c2')];

  it('sorts by revenue high to low, ties by name', () => {
    expect(filterAndSortProducts(rows, {}).map((r) => r.name)).toEqual([
      'Clay Box',
      'Art Set',
      'Bee Kit',
    ]);
  });

  it('filters by search and category', () => {
    expect(filterAndSortProducts(rows, { q: 'kit' }).map((r) => r.name)).toEqual(['Bee Kit']);
    expect(filterAndSortProducts(rows, { categoryId: 'c2' })).toHaveLength(1);
    expect(filterAndSortProducts(rows, { sort: 'name' })[0].name).toBe('Art Set');
  });
});
