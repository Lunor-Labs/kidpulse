'use client';

import { apiClient } from '@/lib/apiClient';
import { isAdminRole, useAuthStore } from '@/stores/authStore';

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

/** One product line in a Meta event; id is the product id, same as the JSON-LD productID. */
export interface MetaContent {
  id: string;
  quantity: number;
  item_price?: number;
}

export interface MetaCookies {
  fbp: string | null;
  fbc: string | null;
}

/** Details of a sale, kept until it is reported (PayHere sales are reported on the success page). */
export interface MetaPurchase {
  orderNumber: string;
  value: number;
  contents: MetaContent[];
}

const PENDING_KEY = 'kp_meta_purchase';
const sentKey = (orderNumber: string) => `kp_meta_purchase_sent_${orderNumber}`;

/** Staff testing the shop are not customers, so their actions are not reported. */
function isStaff(): boolean {
  return isAdminRole(useAuthStore.getState().user?.role);
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/** Meta's browser cookies. The API is on another domain and cannot read them itself. */
export function getMetaCookies(): MetaCookies {
  let fbc = readCookie('_fbc');
  if (!fbc && typeof window !== 'undefined') {
    // Someone who just came from an ad has fbclid in the address before the pixel sets _fbc.
    const fbclid = new URLSearchParams(window.location.search).get('fbclid');
    if (fbclid) fbc = `fb.1.${Date.now()}.${fbclid}`;
  }
  // Keep odd values out of checkout; the server ignores them anyway.
  const tidy = (v: string | null) => (v && v.length <= 1000 ? v : null);
  return { fbp: tidy(readCookie('_fbp')), fbc: tidy(fbc) };
}

export function newEventId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function numItems(contents: MetaContent[]): number {
  return contents.reduce((sum, c) => sum + c.quantity, 0);
}

/** A browser pixel event. Pass eventId when the server sends the same event, so Meta counts it once. */
export function trackMeta(
  eventName: string,
  params: Record<string, unknown>,
  eventId?: string,
): void {
  if (typeof window === 'undefined' || isStaff()) return;
  if (eventId) window.fbq?.('track', eventName, params, { eventID: eventId });
  else window.fbq?.('track', eventName, params);
}

/**
 * ViewContent, AddToCart or InitiateCheckout, in the browser and through our server
 * (Conversions API) with the same event id, so Meta counts it once.
 */
export function trackShoppingEvent(
  eventName: 'ViewContent' | 'AddToCart' | 'InitiateCheckout',
  value: number,
  contents: MetaContent[],
  extra: Record<string, unknown> = {},
): void {
  if (typeof window === 'undefined' || isStaff() || contents.length === 0) return;
  const eventId = newEventId();
  trackMeta(
    eventName,
    {
      ...extra,
      content_ids: [...new Set(contents.map((c) => c.id))],
      contents,
      content_type: 'product',
      num_items: numItems(contents),
      value,
      currency: 'LKR',
    },
    eventId,
  );
  apiClient
    .post(
      '/api/v1/meta/events',
      {
        eventName,
        eventId,
        value,
        contents: contents.map(({ id, quantity }) => ({ id, quantity })),
        contentName: typeof extra.content_name === 'string' ? extra.content_name : null,
        sourceUrl: window.location.href,
        ...getMetaCookies(),
      },
      useAuthStore.getState().accessToken,
    )
    .catch(() => {
      /* tracking must never bother the shopper */
    });
}

/**
 * Purchase, once per order. The order number is the event id; the server sends the same
 * one, so Meta counts the sale once. Value is the products after discounts, without delivery.
 */
export function trackPurchaseOnce(purchase: MetaPurchase): void {
  if (typeof window === 'undefined' || isStaff()) return;
  try {
    if (localStorage.getItem(sentKey(purchase.orderNumber))) return;
    localStorage.setItem(sentKey(purchase.orderNumber), '1');
  } catch {
    /* private mode: send anyway */
  }
  trackMeta(
    'Purchase',
    {
      content_ids: [...new Set(purchase.contents.map((c) => c.id))],
      contents: purchase.contents,
      content_type: 'product',
      num_items: numItems(purchase.contents),
      value: purchase.value,
      currency: 'LKR',
    },
    purchase.orderNumber,
  );
}

/** Keeps a card sale until PayHere sends the shopper back to the success page. */
export function savePendingPurchase(purchase: MetaPurchase): void {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(purchase));
  } catch {
    /* ignore */
  }
}

export function takePendingPurchase(orderNumber: string): MetaPurchase | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const purchase = JSON.parse(raw) as MetaPurchase;
    if (purchase.orderNumber !== orderNumber) return null;
    sessionStorage.removeItem(PENDING_KEY);
    return purchase;
  } catch {
    return null;
  }
}
