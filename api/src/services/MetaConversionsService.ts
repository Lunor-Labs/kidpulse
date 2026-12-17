import { createHash } from 'node:crypto';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';

/** Browser details sent with an event so Meta can match it to a person. */
export interface MetaBrowserContext {
  ip?: string | null;
  userAgent?: string | null;
  /** Meta's own cookies, read in the browser (the API is on another domain). */
  fbp?: string | null;
  fbc?: string | null;
  sourceUrl?: string | null;
}

export interface MetaContent {
  id: string;
  quantity: number;
  item_price?: number;
}

interface MetaCustomer {
  email?: string | null;
  phone?: string | null;
  fullName?: string | null;
  city?: string | null;
  externalId?: string | null;
}

export interface MetaEventInput {
  eventName: 'Purchase' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout';
  /** Same id the browser sends, so Meta counts the event once. */
  eventId: string;
  value: number;
  contents: MetaContent[];
  /** Product name, for single-product events such as ViewContent. */
  contentName?: string | null;
  context: MetaBrowserContext;
  customer?: MetaCustomer;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Meta wants digits with the country code: 0771234567 -> 94771234567. */
export function normalisePhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) return `94${digits.slice(1)}`;
  return digits;
}

/** Hashed (SHA-256) customer details, normalised the way Meta asks. */
export function hashedUserData(customer: MetaCustomer = {}): Record<string, string[]> {
  const out: Record<string, string[]> = { country: [sha256('lk')] };
  const add = (key: string, value: string | null | undefined) => {
    if (value) out[key] = [sha256(value)];
  };
  add('em', customer.email?.trim().toLowerCase());
  add('ph', customer.phone ? normalisePhone(customer.phone) : null);
  const names = customer.fullName?.trim().toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  add('fn', names[0]);
  add('ln', names.length > 1 ? names[names.length - 1] : null);
  add('ct', customer.city?.toLowerCase().replace(/[^a-z]/g, ''));
  add('external_id', customer.externalId);
  return out;
}

function emailList(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Sends events to Meta's Conversions API, so ad sales are counted even when the
 * browser pixel is blocked. Does nothing until META_CAPI_ACCESS_TOKEN is set.
 * Never throws: tracking must not break checkout.
 */
export class MetaConversionsService {
  isEnabled(): boolean {
    return Boolean(env.META_CAPI_ACCESS_TOKEN && env.META_PIXEL_ID);
  }

  /** Our own orders (staff accounts and META_IGNORE_EMAILS) are not ad sales. */
  async isTestEmail(email: string | null | undefined): Promise<boolean> {
    if (!email) return false;
    const normalised = email.trim().toLowerCase();
    if (emailList(env.META_IGNORE_EMAILS).includes(normalised)) return true;
    const staff = await prisma.staffUser.findFirst({
      where: { email: { equals: normalised, mode: 'insensitive' } },
      select: { id: true },
    });
    return staff !== null;
  }

  async send(event: MetaEventInput): Promise<void> {
    if (!this.isEnabled()) return;
    try {
      const { context } = event;
      const userData: Record<string, unknown> = hashedUserData(event.customer);
      if (context.ip) userData.client_ip_address = context.ip;
      if (context.userAgent) userData.client_user_agent = context.userAgent;
      if (context.fbp) userData.fbp = context.fbp;
      if (context.fbc) userData.fbc = context.fbc;

      const body = {
        data: [
          {
            event_name: event.eventName,
            event_id: event.eventId,
            event_time: Math.floor(Date.now() / 1000),
            action_source: 'website',
            event_source_url: context.sourceUrl ?? env.WEB_BASE_URL,
            user_data: userData,
            custom_data: {
              currency: 'LKR',
              value: Math.round(event.value * 100) / 100,
              content_type: 'product',
              ...(event.contentName ? { content_name: event.contentName } : {}),
              content_ids: [...new Set(event.contents.map((c) => c.id))],
              contents: event.contents,
              num_items: event.contents.reduce((sum, c) => sum + c.quantity, 0),
            },
          },
        ],
        ...(env.META_TEST_EVENT_CODE ? { test_event_code: env.META_TEST_EVENT_CODE } : {}),
      };
      const url = `https://graph.facebook.com/${env.META_GRAPH_VERSION}/${env.META_PIXEL_ID}/events?access_token=${encodeURIComponent(env.META_CAPI_ACCESS_TOKEN ?? '')}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      const text = await res.text().catch(() => '');
      if (!res.ok) {
        logger.warn(
          { status: res.status, body: text.slice(0, 500), event: event.eventName, eventId: event.eventId },
          'Meta Conversions API rejected an event'
        );
        return;
      }
      // Purchases are few and worth seeing in the logs; the rest would be noise.
      const log = event.eventName === 'Purchase' ? logger.info.bind(logger) : logger.debug.bind(logger);
      log(
        { event: event.eventName, eventId: event.eventId, value: event.value, test: Boolean(env.META_TEST_EVENT_CODE), meta: text.slice(0, 200) },
        'Meta Conversions API accepted an event'
      );
    } catch (err) {
      logger.warn({ err, event: event.eventName }, 'Meta Conversions API call failed');
    }
  }

  /**
   * Reports a sale. Value is what the products cost after discounts, without
   * delivery. The order number is the event id, matching the browser's Purchase.
   */
  async trackPurchase(orderId: string): Promise<void> {
    if (!this.isEnabled()) {
      logger.info({ orderId }, 'Meta Purchase not sent: META_CAPI_ACCESS_TOKEN is not set');
      return;
    }
    try {
      const order = await prisma.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      });
      if (!order) {
        logger.warn({ orderId }, 'Meta Purchase not sent: order not found');
        return;
      }
      // Orders staff type in from WhatsApp, phone etc. never came through the site's ads.
      if (order.channel !== 'WEBSITE') {
        logger.info({ orderNumber: order.orderNumber }, 'Meta Purchase not sent: not a website order');
        return;
      }
      if (await this.isTestEmail(order.shipEmail)) {
        logger.info({ orderNumber: order.orderNumber }, 'Meta Purchase not sent: test order');
        return;
      }
      const context = (order.metaContext ?? {}) as MetaBrowserContext;
      await this.send({
        eventName: 'Purchase',
        eventId: order.orderNumber,
        value: Math.max(0, Number(order.subtotal) - Number(order.discountAmount)),
        contents: order.items.map((item) => ({
          id: item.productId,
          quantity: item.quantity,
          item_price: Number(item.price),
        })),
        context: {
          ...context,
          sourceUrl: `${env.WEB_BASE_URL}/checkout/success/${order.orderNumber}`,
        },
        customer: {
          email: order.shipEmail,
          phone: order.shipPhone,
          fullName: order.shipFullName,
          city: order.shipCity,
          externalId: order.userId,
        },
      });
    } catch (err) {
      logger.warn({ err, orderId }, 'Meta Purchase tracking failed');
    }
  }
}

export const metaConversions = new MetaConversionsService();
