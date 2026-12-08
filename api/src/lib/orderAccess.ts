import { randomBytes, timingSafeEqual } from 'node:crypto';

/** Customer-facing order number for a database counter value, e.g. 10001 → "KP-10001". */
export function formatOrderNumber(seq: number): string {
  return `KP-${seq}`;
}

/** Random secret that lets a guest (not logged in) open their order's payment pages. */
export function generateOrderAccessKey(): string {
  return randomBytes(18).toString('base64url');
}

interface AccessibleOrder {
  userId: string;
  accessKey: string | null;
}

/**
 * Order numbers count up, so they are guessable: knowing one must not be
 * enough to see the order. Access is allowed for the logged-in owner, or for
 * anyone holding the order's secret key (a guest straight after checkout).
 *
 * Orders placed before keys existed have random, unguessable numbers, so they
 * keep the earlier rule: open to guests, closed to other logged-in users.
 */
export function canAccessOrder(
  order: AccessibleOrder,
  userId: string | null,
  key: string | null
): boolean {
  if (userId && userId === order.userId) return true;
  if (order.accessKey === null) return !userId;
  if (!key) return false;
  const expected = Buffer.from(order.accessKey);
  const given = Buffer.from(key);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
