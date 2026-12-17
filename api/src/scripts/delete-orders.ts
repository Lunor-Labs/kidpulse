/**
 * Permanently delete test orders.
 *
 * Usage (from api/, local dev — runs through tsx and loads ../.env):
 *   npm run orders:delete -- KP-10001 KP-10002            # dry run: shows what would go
 *   npm run orders:delete -- KP-10001 KP-10002 --confirm  # actually deletes
 *
 * Inside a deployed container (compiled dist/, no tsx needed):
 *   npm run delete-orders -- KP-10001 KP-10002 --confirm
 *
 * Safeguards:
 * - Only CANCELLED orders can be deleted. Cancel in the admin panel first:
 *   that is what puts the items back in stock (deleting does not).
 * - If any order number is unknown or not cancelled, nothing is deleted.
 * - Without --confirm it only prints what would be deleted.
 * - Each order's coupon-use record is removed and the coupon's use counter
 *   lowered, in the same transaction as the delete. Items, payments and the
 *   status history are removed with the order by the database.
 *
 * Deleted order numbers are not reused: the counter keeps going.
 * Only DATABASE_URL is required.
 */

import { prisma } from '../lib/prisma';

function usage(message: string): never {
  console.error(`${message}\n`);
  console.error('Usage: npm run orders:delete -- <order number> [<order number> ...] [--confirm]');
  process.exit(1);
}

function formatLKR(v: unknown): string {
  return `LKR ${Number(v).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const confirm = args.includes('--confirm');
  const unknownFlags = args.filter((a) => a.startsWith('--') && a !== '--confirm');
  if (unknownFlags.length) usage(`Unknown option: ${unknownFlags.join(', ')}`);
  const orderNumbers = [...new Set(args.filter((a) => !a.startsWith('--')).map((a) => a.trim().toUpperCase()))];
  if (orderNumbers.length === 0) usage('Give at least one order number.');

  const orders = await prisma.order.findMany({
    where: { orderNumber: { in: orderNumbers } },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      total: true,
      shipFullName: true,
      createdAt: true,
      stockReturnedAt: true,
      _count: { select: { items: true, payments: true } },
    },
  });
  const byNumber = new Map(orders.map((o) => [o.orderNumber, o]));

  const problems: string[] = [];
  for (const number of orderNumbers) {
    const order = byNumber.get(number);
    if (!order) problems.push(`${number}: not found`);
    else if (order.status !== 'CANCELLED') {
      problems.push(`${number}: status is ${order.status}. Cancel it in the admin panel first.`);
    }
  }
  if (problems.length) {
    console.error('Nothing was deleted:');
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }

  const redemptions = await prisma.couponRedemption.findMany({
    where: { orderId: { in: orders.map((o) => o.id) } },
    select: { id: true, orderId: true, couponId: true },
  });
  const couponCodes = new Map(
    (
      await prisma.coupon.findMany({
        where: { id: { in: redemptions.map((r) => r.couponId) } },
        select: { id: true, code: true },
      })
    ).map((c) => [c.id, c.code])
  );

  console.log(`${confirm ? 'Deleting' : 'Would delete'} ${orders.length} order(s):\n`);
  for (const o of orders) {
    const coupon = redemptions.find((r) => r.orderId === o.id);
    const extras = [
      `${o._count.items} item(s)`,
      `${o._count.payments} payment record(s)`,
      coupon ? `frees coupon ${couponCodes.get(coupon.couponId) ?? coupon.couponId}` : null,
      o.stockReturnedAt ? null : 'stock was NOT returned on cancel (cancelled before that existed): adjust by hand',
    ].filter(Boolean);
    console.log(
      `  ${o.orderNumber}  ${o.shipFullName}  ${formatLKR(o.total)}  placed ${o.createdAt.toISOString().slice(0, 10)}`
    );
    console.log(`      ${extras.join(' · ')}`);
  }

  if (!confirm) {
    console.log('\nDry run: nothing changed. Run again with --confirm to delete.');
    return;
  }

  await prisma.$transaction(async (tx) => {
    for (const r of redemptions) {
      await tx.couponRedemption.delete({ where: { id: r.id } });
      await tx.coupon.updateMany({
        where: { id: r.couponId, totalRedemptions: { gt: 0 } },
        data: { totalRedemptions: { decrement: 1 } },
      });
    }
    // Items, payments and status history are removed by ON DELETE CASCADE.
    await tx.order.deleteMany({ where: { id: { in: orders.map((o) => o.id) }, status: 'CANCELLED' } });
  });

  console.log(`\nDeleted ${orders.length} order(s).`);
}

main()
  .catch((error) => {
    console.error('Failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
