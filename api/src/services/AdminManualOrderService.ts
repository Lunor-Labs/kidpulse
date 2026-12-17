import { randomUUID } from 'node:crypto';
import { AppError } from '../lib/AppError';
import { lineAddOnCost, orderCostSnapshot } from '../lib/costs';
import { GIFT_CARD_MIN_GIFTS } from '../lib/giftCard';
import { logger } from '../lib/logger';
import { isNoEmailAddress, noEmailAddress } from '../lib/noEmail';
import { formatOrderNumber, generateOrderAccessKey } from '../lib/orderAccess';
import { prisma } from '../lib/prisma';
import type { ManualOrderInput } from '../types/adminSchemas';
import type { AuthUser } from '../types/express';
import { loadCostSettings } from './CostService';
import { OrderService } from './OrderService';
import { takeOrderStock } from './OrderStockService';

export const CHANNEL_LABEL: Record<string, string> = {
  WEBSITE: 'Website',
  WHATSAPP: 'WhatsApp',
  FACEBOOK: 'Facebook',
  INSTAGRAM: 'Instagram',
  PHONE: 'Phone call',
  IN_PERSON: 'In person',
  OTHER: 'Other',
};

/** Stand-in address for an order handed over in person. */
const PICKUP_ADDRESS = {
  addressLine1: 'Collected in person',
  addressLine2: null,
  city: '-',
  district: '-',
  postalCode: null,
};

/** How far back an order can be dated when it is entered after the fact. */
const MAX_BACKDATE_DAYS = 366;

export interface ManualOrderResult {
  orderNumber: string;
  total: number;
}

export interface CustomerLookupDto {
  fullName: string;
  phone: string;
  /** Null when the customer has no email. */
  email: string | null;
  address: {
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    district: string;
    postalCode: string | null;
  } | null;
  orderCount: number;
  lastOrderNumber: string;
  lastOrderAt: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** The last nine digits of a phone number, so 077…, +9477… and 9477… all match. */
export function phoneKey(phone: string): string {
  return phone.replace(/\D/g, '').slice(-9);
}

/**
 * Resolves the moment an order is recorded as placed: now, or an earlier time
 * when staff enter an order after the fact. Never in the future.
 */
export function resolvePlacedAt(placedAt: string | null | undefined, now: Date): Date {
  if (!placedAt) return now;
  const at = new Date(placedAt);
  if (Number.isNaN(at.getTime())) throw new AppError('Order date is not valid', 400);
  if (at.getTime() > now.getTime() + 60_000)
    throw new AppError('Order date cannot be in the future', 400);
  if (now.getTime() - at.getTime() > MAX_BACKDATE_DAYS * 24 * 60 * 60 * 1000) {
    throw new AppError('Order date is more than a year ago', 400);
  }
  return at;
}

/** Orders staff type in from WhatsApp, Facebook, phone calls or the shop counter. */
export class AdminManualOrderService {
  constructor(private orderService = new OrderService()) {}

  async create(
    staff: AuthUser,
    input: ManualOrderInput,
    now = new Date(),
  ): Promise<ManualOrderResult> {
    const placedAt = resolvePlacedAt(input.placedAt, now);

    // Same prices, stock checks and pack rules as the website.
    const priced = await this.orderService.priceItems(input.items, { includeHidden: true });
    // Only the super admin sees and sets costs; anyone else gets the catalogue cost.
    const canSetCost = staff.role === 'super_admin';
    const lines = priced.items.map((item, i) => {
      const { unitPrice, details, unitCost } = input.items[i];
      const costed =
        canSetCost && unitCost !== null && unitCost !== undefined
          ? { ...item, unitCost: round2(unitCost) }
          : item;
      const named = details ? { ...costed, name: `${item.name} — ${details}` } : costed;
      if (unitPrice === null || unitPrice === undefined) return named;
      return { ...named, price: unitPrice, lineTotal: round2(unitPrice * item.quantity) };
    });
    for (const line of lines) {
      if (!line.giftCard) continue;
      if (!line.isPersonalizable) {
        throw new AppError(`"${line.productName}" does not come with a thank-you card`, 400);
      }
      if (line.quantity < GIFT_CARD_MIN_GIFTS) {
        throw new AppError(
          `Thank-you cards need ${GIFT_CARD_MIN_GIFTS} or more of "${line.productName}"`,
          400,
        );
      }
    }

    const subtotal = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0));
    if (input.discountAmount > subtotal) {
      throw new AppError('Discount cannot be more than the items total', 400);
    }
    const discountAmount = round2(input.discountAmount);
    const shippingAmount = round2(input.shippingAmount);
    const total = round2(subtotal - discountAmount + shippingAmount);

    const email = input.customer.email ?? noEmailAddress(input.customer.phone);
    const userId = await this.customerProfile(email, input.customer.fullName, input.customer.phone);
    const address =
      input.fulfilment === 'PICKUP' || !input.address
        ? PICKUP_ADDRESS
        : {
            ...input.address,
            addressLine2: input.address.addressLine2 || null,
            postalCode: input.address.postalCode || null,
          };
    const channelLabel = CHANNEL_LABEL[input.channel] ?? input.channel;
    const costSettings = await loadCostSettings();

    const order = await prisma.$transaction(async (tx) => {
      const draft = await tx.order.create({
        data: {
          orderNumber: `PENDING-${randomUUID()}`,
          accessKey: generateOrderAccessKey(),
          userId,
          channel: input.channel,
          status: input.status,
          paymentMethod: input.paymentMethod,
          paymentStatus: input.paid ? 'PAID' : 'UNPAID',
          subtotal,
          discountAmount,
          shippingAmount,
          total,
          shipFullName: input.customer.fullName,
          shipPhone: input.customer.phone,
          shipEmail: email,
          shipAddressLine1: address.addressLine1,
          shipAddressLine2: address.addressLine2,
          shipCity: address.city,
          shipDistrict: address.district,
          shipPostalCode: address.postalCode,
          notes: input.notes || null,
          createdAt: placedAt,
          ...orderCostSnapshot(
            { paymentMethod: input.paymentMethod, total, isPickup: input.fulfilment === 'PICKUP' },
            costSettings,
          ),
          items: {
            create: lines.map((item) => ({
              productId: item.productId,
              variantId: item.variantId,
              name: item.name,
              imageUrl: item.imageUrl,
              price: item.price,
              quantity: item.quantity,
              lineTotal: item.lineTotal,
              stageOptionIds: item.stageSelections?.map((s) => s.optionId) ?? [],
              stageStockTaken: item.stageStockTaken ?? undefined,
              giftCard: item.giftCard ?? undefined,
              unitCost: item.unitCost,
              unitPackaging: item.unitPackaging,
              addOnCost: lineAddOnCost(Boolean(item.giftCard), item.quantity, costSettings),
            })),
          },
          statusEvents: {
            create: {
              toStatus: input.status,
              actorType: 'ADMIN',
              actorId: staff.id,
              note: `Added by ${staff.email} from ${channelLabel}`,
              createdAt: placedAt,
            },
          },
          ...(input.paid && {
            payments: {
              create: {
                provider: 'MANUAL',
                status: 'SUCCESS',
                amount: total,
                rawPayload: JSON.stringify({ method: input.paymentMethod, recordedBy: staff.id }),
              },
            },
          }),
        },
        select: { id: true, orderSeq: true },
      });
      const numbered = await tx.order.update({
        where: { id: draft.id },
        data: { orderNumber: formatOrderNumber(draft.orderSeq) },
        select: { orderNumber: true },
      });
      await takeOrderStock(tx, lines);
      return numbered;
    });

    logger.info(
      { orderNumber: order.orderNumber, channel: input.channel, staffId: staff.id },
      'Manual order added',
    );

    await this.orderService.sendLowStockAlerts(lines).catch((err) => {
      logger.warn({ err }, 'Low-stock alert email failed');
    });
    if (input.sendConfirmation && !isNoEmailAddress(email)) {
      await this.orderService.sendConfirmationFor(order.orderNumber).catch((err) => {
        logger.warn({ err }, 'Manual order confirmation email failed');
      });
    }
    return { orderNumber: order.orderNumber, total };
  }

  /** The customer's profile, found by email or created; phone-only customers get a stand-in email. */
  private async customerProfile(email: string, fullName: string, phone: string): Promise<string> {
    const existing = await prisma.userProfile.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) return existing.id;
    const created = await prisma.userProfile.create({
      data: { id: randomUUID(), email, fullName, phone },
      select: { id: true },
    });
    return created.id;
  }

  /**
   * The details from a customer's latest order, found by phone or email, so a
   * repeat customer's name and address need not be typed again.
   */
  async lookupCustomer(query: string): Promise<CustomerLookupDto | null> {
    const q = query.trim();
    const isEmail = q.includes('@');
    const key = phoneKey(q);
    if (!isEmail && key.length < 9) return null;

    const where = isEmail
      ? { shipEmail: { equals: q.toLowerCase(), mode: 'insensitive' as const } }
      : { shipPhone: { contains: key.slice(-4) } };
    const candidates = await prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 300,
      select: {
        orderNumber: true,
        createdAt: true,
        shipFullName: true,
        shipPhone: true,
        shipEmail: true,
        shipAddressLine1: true,
        shipAddressLine2: true,
        shipCity: true,
        shipDistrict: true,
        shipPostalCode: true,
      },
    });
    // Numbers are stored as typed ("077 123 4567"), so the database only matches the last
    // four digits, which are always written together; the full number is checked here.
    const matches = isEmail ? candidates : candidates.filter((o) => phoneKey(o.shipPhone) === key);
    const latest = matches[0];
    if (!latest) return null;
    const delivered = matches.find((o) => o.shipAddressLine1 !== PICKUP_ADDRESS.addressLine1);
    return {
      fullName: latest.shipFullName,
      phone: latest.shipPhone,
      email: isNoEmailAddress(latest.shipEmail) ? null : latest.shipEmail,
      address: delivered
        ? {
            addressLine1: delivered.shipAddressLine1,
            addressLine2: delivered.shipAddressLine2,
            city: delivered.shipCity,
            district: delivered.shipDistrict,
            postalCode: delivered.shipPostalCode,
          }
        : null,
      orderCount: matches.length,
      lastOrderNumber: latest.orderNumber,
      lastOrderAt: latest.createdAt.toISOString(),
    };
  }
}
