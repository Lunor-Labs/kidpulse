/**
 * Permanently delete orders, e.g. test orders: by order number, by email, or both.
 *
 * Usage (from api/, local dev — runs through tsx and loads ../.env):
 *   npm run orders:delete -- KP-10001 KP-10002                 # dry run: shows what would go
 *   npm run orders:delete -- --email test@example.com          # every order for that email
 *   npm run orders:delete -- --email test@example.com --confirm  # actually deletes
 *
 * Inside a deployed container (compiled dist/, no tsx needed):
 *   npm run delete-orders -- --email test@example.com --confirm
 *
 * Which orders:
 * - Order numbers: those orders, in any status.
 * - --email: every order, in any status, whose delivery email or customer
 *   account email is that address (capital letters ignored). Can be repeated
 *   and combined with order numbers.
 *
 * Safeguards:
 * - Without --confirm it only prints what would be deleted.
 * - If any order number is unknown, or an email has no orders, nothing is deleted.
 * - Stock: an order that was not cancelled and has not shipped gets its items
 *   put back in stock, the same way cancelling does. Shipped or delivered
 *   orders are not restocked (the parcel left the shop); cancelled orders
 *   already had their stock returned when they were cancelled.
 * - Each order's coupon use is removed and the coupon's use counter lowered.
 * - All of it happens in one transaction: either everything or nothing.
 * Items, payments and the status history are removed with the order by the
 * database. Customer accounts are kept.
 *
 * Deleted order numbers are not reused: the counter keeps going.
 * Only DATABASE_URL is required.
 */

import { prisma } from '../lib/prisma';
import { returnOrderStock } from '../services/OrderStockService';

const SHIPPED = ['SHIPPED', 'DELIVERED'];

function usage(message: string): never {
  console.error(`${message}\n`);
  console.error(
    'Usage: npm run orders:delete -- [<order number> ...] [--email <address> ...] [--confirm]'
  );
  process.exit(1);
}

function formatLKR(v: unknown): string {
  return `LKR ${Number(v).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

interface Args {
  orderNumbers: string[];
  emails: string[];
  confirm: boolean;
}

export function parseArgs(argv: string[]): Args {
  const orderNumbers: string[] = [];
  const emails: string[] = [];
  let confirm = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--confirm') confirm = true;
    else if (arg === '--email' || arg.startsWith('--email=')) {
      const value = arg === '--email' ? argv[++i] : arg.slice('--email='.length);
      if (!value || value.startsWith('--')) usage('--email needs an address after it.');
      if (!value.includes('@')) usage(`Not an email address: ${value}`);
      emails.push(value.trim().toLowerCase());
    } else if (arg.startsWith('--')) usage(`Unknown option: ${arg}`);
    else orderNumbers.push(arg.trim().toUpperCase());
  }
  if (orderNumbers.length === 0 && emails.length === 0) {
    usage('Give at least one order number or --email address.');
  }
  return { orderNumbers: [...new Set(orderNumbers)], emails: [...new Set(emails)], confirm };
}

/** What happens to an order's stock when it is deleted. */
function stockNote(status: string, stockReturnedAt: Date | null): string {
  if (stockReturnedAt) return 'stock already returned';
  if (SHIPPED.includes(status)) return 'shipped: stock NOT returned';
  if (status === 'CANCELLED') {
    return 'stock was NOT returned on cancel (cancelled before that existed): adjust by hand';
  }
  return 'items go back in stock';
}

async function main(): Promise<void> {
  const { orderNumbers, emails, confirm } = parseArgs(process.argv.slice(2));

  const emailFilters = emails.flatMap((email) => [
    { shipEmail: { equals: email, mode: 'insensitive' as const } },
    { user: { email: { equals: email, mode: 'insensitive' as const } } },
  ]);
  const orders = await prisma.order.findMany({
    where: {
      OR: [...(orderNumbers.length ? [{ orderNumber: { in: orderNumbers } }] : []), ...emailFilters],
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      total: true,
      shipFullName: true,
      shipEmail: true,
      createdAt: true,
      stockReturnedAt: true,
      user: { select: { email: true } },
      _count: { select: { items: true, payments: true } },
    },
  });

  const problems: string[] = [];
  const found = new Set(orders.map((o) => o.orderNumber));
  for (const number of orderNumbers) {
    if (!found.has(number)) problems.push(`${number}: not found`);
  }
  for (const email of emails) {
    const matches = orders.some(
      (o) => o.shipEmail.toLowerCase() === email || o.user.email?.toLowerCase() === email
    );
    if (!matches) problems.push(`${email}: no orders with this email`);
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
      stockNote(o.status, o.stockReturnedAt),
    ].filter(Boolean);
    console.log(
      `  ${o.orderNumber}  ${o.status}  ${o.shipFullName} <${o.shipEmail}>  ${formatLKR(o.total)}  placed ${o.createdAt.toISOString().slice(0, 10)}`
    );
    console.log(`      ${extras.join(' · ')}`);
  }

  if (!confirm) {
    console.log('\nDry run: nothing changed. Run again with --confirm to delete.');
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      for (const o of orders) {
        // Cancelled orders were restocked when cancelled; the rest are restocked
        // here unless they shipped (returnOrderStock checks both).
        if (o.status !== 'CANCELLED') await returnOrderStock(tx, o.id, o.status);
      }
      for (const r of redemptions) {
        await tx.couponRedemption.delete({ where: { id: r.id } });
        await tx.coupon.updateMany({
          where: { id: r.couponId, totalRedemptions: { gt: 0 } },
          data: { totalRedemptions: { decrement: 1 } },
        });
      }
      // Items, payments and status history are removed by ON DELETE CASCADE.
      await tx.order.deleteMany({ where: { id: { in: orders.map((o) => o.id) } } });
    },
    { timeout: 60_000 }
  );

  console.log(`\nDeleted ${orders.length} order(s).`);
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error('Failed:', error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
