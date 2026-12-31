import { randomUUID } from 'node:crypto';
import { env } from '../config/env';
import { AppError } from '../lib/AppError';
import { logger } from '../lib/logger';
import {
  lineAddOnCost,
  orderCostSnapshot,
  resolveUnitCost,
  resolveUnitPackaging,
} from '../lib/costs';
import { assertGiftCardRules, giftCardSummary, parseStoredGiftCard } from '../lib/giftCard';
import { formatOrderNumber, generateOrderAccessKey } from '../lib/orderAccess';
import { prisma } from '../lib/prisma';
import type { AuthUser } from '../types/express';
import type { CheckoutInput, CheckoutShippingInput } from '../types/accountSchemas';
import type { CheckoutResultDto, OrderDto } from '../types/dto';
import { PromotionsService } from './PromotionsService';
import { EmailService } from './EmailService';
import { type MetaBrowserContext, metaConversions } from './MetaConversionsService';
import { loadCostSettings } from './CostService';
import { takeOrderStock } from './OrderStockService';
import { ProfileService } from './ProfileService';

type FullOrderRow = NonNullable<Awaited<ReturnType<OrderService['findOrderWithItems']>>>;

export class OrderService {
  constructor(
    private promotions = new PromotionsService(),
    private profileService = new ProfileService(),
    private emailService = new EmailService(),
    private meta = metaConversions
  ) {}

  async checkout(
    user: AuthUser | null,
    input: CheckoutInput,
    metaContext: MetaBrowserContext = {}
  ): Promise<CheckoutResultDto> {
    const shipping = await this.resolveShipping(user, input);
    // A guest's coupon counts against the account their email already has, so
    // checking out without logging in cannot reuse a once-per-customer code.
    const couponUserId =
      user?.id ?? (input.couponCode ? await this.accountIdForEmail(shipping.email) : null);
    const { priced, pricing, itemDiscountAmount, discountAmount, shippingAmount, total } = await this.quote(
      couponUserId,
      input.items,
      input.couponCode
    );
    assertGiftCardRules(priced.items, input.paymentMethod);

    let effectiveUser = user;
    let createdAccount = false;
    let emailVerificationSent = false;
    if (!effectiveUser) {
      const result = await this.autoProvisionAccount(shipping.email, shipping.fullName);
      effectiveUser = {
        id: result.userId,
        email: shipping.email,
        fullName: shipping.fullName,
        role: 'customer',
      };
      createdAccount = result.created;
      emailVerificationSent = result.emailSent;
    }
    await this.profileService.ensureProfile(effectiveUser);

    const accessKey = generateOrderAccessKey();
    const costSettings = await loadCostSettings();
    try {
      const created = await prisma.$transaction(async (tx) => {
        // The number comes from the orderSeq counter, which is only known once
        // the row exists: insert under a placeholder, then rename inside the
        // same transaction so the placeholder is never visible.
        const draft = await tx.order.create({
          data: {
            orderNumber: `PENDING-${randomUUID()}`,
            accessKey,
            userId: effectiveUser!.id,
            status: input.paymentMethod === 'COD' ? 'PENDING' : 'PENDING_PAYMENT',
            paymentMethod: input.paymentMethod,
            paymentStatus: input.paymentMethod === 'COD' ? 'UNPAID' : 'UNPAID',
            subtotal: priced.subtotal,
            discountAmount,
            autoDiscountAmount: itemDiscountAmount,
            couponDiscountAmount: pricing.couponDiscountAmount,
            shippingAmount,
            total,
            couponId: pricing.coupon?.id ?? null,
            couponCode: pricing.coupon?.code ?? null,
            shipFullName: shipping.fullName,
            shipPhone: shipping.phone,
            shipEmail: shipping.email,
            shipAddressLine1: shipping.addressLine1,
            shipAddressLine2: shipping.addressLine2 ?? null,
            shipCity: shipping.city,
            shipDistrict: shipping.district,
            shipPostalCode: shipping.postalCode ?? null,
            shipCountry: shipping.country ?? 'Sri Lanka',
            notes: input.notes ?? null,
            metaContext: { ...metaContext },
            // Today's costs, kept with the order so later changes never alter its profit.
            ...orderCostSnapshot(
              { paymentMethod: input.paymentMethod, total, isPickup: false },
              costSettings
            ),
            items: {
              create: priced.items.map((item) => ({
                productId: item.productId,
                variantId: item.variantId,
                name: item.name,
                imageUrl: item.imageUrl,
                price: item.price,
                quantity: item.quantity,
                lineTotal: item.lineTotal,
                // Store flat list of optionIds for record-keeping
                stageOptionIds: item.stageSelections?.map((s) => s.optionId) ?? [],
                // Exactly what is taken from character stock below; a cancellation returns it.
                stageStockTaken: item.stageStockTaken ?? undefined,
                giftCard: item.giftCard ?? undefined,
                unitCost: item.unitCost,
                unitPackaging: item.unitPackaging,
                addOnCost: lineAddOnCost(Boolean(item.giftCard), item.quantity, costSettings),
              })),
            },
          },
          select: { id: true, orderSeq: true },
        });
        const order = await tx.order.update({
          where: { id: draft.id },
          data: { orderNumber: formatOrderNumber(draft.orderSeq) },
          include: { items: { include: { product: { select: { slug: true } } } } },
        });

        await takeOrderStock(tx, priced.items);

        return order;
      });

      if (pricing.coupon) {
        await this.promotions
          .recordRedemption(pricing.coupon.id, effectiveUser!.id, created.id)
          .catch(() => undefined);
      }

      if (!input.addressId && input.shippingAddress) {
        await this.saveCheckoutAddress(effectiveUser!.id, shipping).catch((err) => {
          logger.warn({ err }, 'Saving checkout address failed');
        });
      }

      const dto = this.toDto(created as FullOrderRow);
      await this.sendPostCheckoutEmails(dto, createdAccount).catch((err) => {
        logger.warn({ err }, 'Post-checkout email failed');
      });
      await this.sendLowStockAlerts(priced.items).catch((err) => {
        logger.warn({ err }, 'Low-stock alert email failed');
      });

      // Card payments count as sales when PayHere confirms them (PayHereService).
      if (input.paymentMethod !== 'PAYHERE') void this.meta.trackPurchase(created.id);
      const isTestOrder = await this.meta.isTestEmail(shipping.email).catch(() => false);

      return { order: dto, accessKey, createdAccount, emailVerificationSent, isTestOrder };
    } catch (error) {
      logger.error({ error, userId: effectiveUser?.id }, 'Order creation failed');
      throw new AppError('Unable to place order', 500);
    }
  }

  /**
   * Prices a cart exactly as an order is priced: catalogue prices (pack,
   * option or product), promotions and coupon, then delivery, which is free
   * once the discounted subtotal reaches the threshold in Settings. Checkout
   * and the checkout page's preview both use it, so the page shows what is charged.
   */
  async quote(userId: string | null, items: CheckoutInput['items'], couponCode?: string | null) {
    const priced = await this.priceItems(items);

    const adminSettings = await prisma.adminSettings.findUnique({
      where: { id: 'singleton' },
      select: { defaultShippingCost: true, freeShippingThreshold: true },
    });
    const DEFAULT_SHIPPING = Number(adminSettings?.defaultShippingCost ?? 350);
    const FREE_THRESHOLD = Number(adminSettings?.freeShippingThreshold ?? 5000);

    const groupedForPromotions = new Map<string, { productId: string; categoryId: string; price: number; quantity: number; lineTotal: number }>();
    for (const item of priced.items) {
      const existing = groupedForPromotions.get(item.productId);
      if (existing) {
        existing.quantity += item.quantity;
        existing.lineTotal = Math.round((existing.lineTotal + item.lineTotal) * 100) / 100;
      } else {
        groupedForPromotions.set(item.productId, {
          productId: item.productId,
          categoryId: item.categoryId,
          price: item.price,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
        });
      }
    }

    const pricing = await this.promotions.applyToCart(
      userId,
      [...groupedForPromotions.values()],
      couponCode ?? null
    );
    const itemDiscountAmount = pricing.autoDiscountAmount + pricing.quantityDiscountAmount;
    const discountAmount = pricing.totalDiscount;
    const subtotalAfterDiscount = Math.max(0, priced.subtotal - discountAmount);

    let shippingAmount: number;
    if (subtotalAfterDiscount >= FREE_THRESHOLD) {
      shippingAmount = 0;
    } else {
      const productShippingCosts = priced.items
        .map((i) => i.shippingCost)
        .filter((c): c is number => c !== null && c !== undefined);
      shippingAmount = productShippingCosts.length > 0
        ? Math.max(...productShippingCosts)
        : DEFAULT_SHIPPING;
    }

    const total = subtotalAfterDiscount + shippingAmount;

    return {
      priced,
      pricing,
      itemDiscountAmount,
      discountAmount,
      subtotalAfterDiscount,
      shippingAmount,
      freeShippingThreshold: FREE_THRESHOLD,
      total,
    };
  }

  async listForUser(user: AuthUser): Promise<OrderDto[]> {
    await this.profileService.ensureProfile(user);
    const rows = await prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: { items: { include: { product: { select: { slug: true } } } } },
    });
    return rows.map((r) => this.toDto(r as FullOrderRow));
  }

  async getForUserByNumber(user: AuthUser, orderNumber: string): Promise<OrderDto> {
    const row = await this.findOrderWithItems({ userId: user.id, orderNumber });
    if (!row) throw new AppError('Order not found', 404);
    return this.toDto(row);
  }

  /** Order confirmation (and bank details for bank transfers) for an order staff added by hand. */
  async sendConfirmationFor(orderNumber: string): Promise<void> {
    const row = await this.findOrderWithItems({ orderNumber });
    if (!row) return;
    await this.sendPostCheckoutEmails(this.toDto(row as FullOrderRow), false);
  }

  private findOrderWithItems(where: { userId?: string; orderNumber: string }) {
    return prisma.order.findFirst({
      where,
      include: { items: { include: { product: { select: { slug: true } } } } },
    });
  }

  /** Catalogue prices and stock checks for order lines; also used for orders staff add by hand. */
  async priceItems(
    items: CheckoutInput['items'],
    /** Staff orders may use products hidden from the shop, e.g. custom kits. */
    options: { includeHidden?: boolean } = {}
  ) {
    if (items.length === 0) throw new AppError('Cart is empty', 400);
    const products = await prisma.product.findMany({
      where: {
        id: { in: items.map((i) => i.productId) },
        deletedAt: null,
        ...(options.includeHidden ? {} : { isActive: true }),
      },
      include: {
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        variants: { where: { deletedAt: null, isActive: true } },
      },
    });
    const byId = new Map(products.map((p) => [p.id, p]));

    // Collect selected stage options for stock validation and stage-1 pricing.
    const allStageOptionIds = items
      .flatMap((i) => [
        ...(i.stage1OptionId ? [i.stage1OptionId] : []),
        ...(i.stageSelections?.map((s) => s.optionId) ?? []),
      ])
      .filter(Boolean);
    const stageOptions = allStageOptionIds.length > 0
      ? await prisma.variantStageOption.findMany({
          where: { id: { in: allStageOptionIds }, isActive: true },
          select: {
            id: true,
            stockQuantity: true,
            label: true,
            priceOverride: true,
            costPrice: true,
            packagingCost: true,
            stage: { select: { productId: true, stageOrder: true } },
          },
        })
      : [];
    const stageOptionsMap = new Map(stageOptions.map((opt) => [opt.id, opt]));
    // Units of each character the whole cart needs: per-pack count × packs,
    // summed across lines, so two lines sharing a character cannot oversell it.
    const stageNeed = new Map<string, number>();
    for (const i of items) {
      for (const sel of i.stageSelections ?? []) {
        stageNeed.set(sel.optionId, (stageNeed.get(sel.optionId) ?? 0) + sel.quantity * i.quantity);
      }
    }
    // The same goes for plain stock: one gift with two different cards is two lines.
    const stockKey = (i: CheckoutInput['items'][number]) => `${i.productId}:${i.variantId ?? ''}`;
    const stockNeed = new Map<string, number>();
    for (const i of items) {
      stockNeed.set(stockKey(i), (stockNeed.get(stockKey(i)) ?? 0) + i.quantity);
    }

    let subtotal = 0;
    const priced = items.map((input) => {
      const product = byId.get(input.productId);
      if (!product) throw new AppError('Product no longer available', 400);

      const variant = input.variantId
        ? product.variants.find((v) => v.id === input.variantId)
        : null;
      if (input.variantId && !variant) {
        throw new AppError(`Selected option of "${product.name}" is no longer available`, 400);
      }

      // ✅ Validate stageSelections — check stock per character per quantity
      const stageSelections = input.stageSelections ?? null;
      if (stageSelections?.length && !input.stage1OptionId) {
        throw new AppError(`Please reselect the pack for "${product.name}"`, 400);
      }
      const stage1Option = input.stage1OptionId
        ? stageOptionsMap.get(input.stage1OptionId)
        : undefined;
      if (
        input.stage1OptionId &&
        (!stage1Option ||
          stage1Option.stage.productId !== product.id ||
          stage1Option.stage.stageOrder !== 0)
      ) {
        throw new AppError(`Selected pack of "${product.name}" is no longer available`, 400);
      }
      if (stageSelections && stageSelections.length > 0) {
        for (const sel of stageSelections) {
          const opt = stageOptionsMap.get(sel.optionId);
          if (!opt) {
            throw new AppError(`A selected character for "${product.name}" is no longer available`, 400);
          }
          if (opt.stockQuantity < (stageNeed.get(sel.optionId) ?? sel.quantity)) {
            throw new AppError(
              `Only ${opt.stockQuantity} left of "${opt.label}" for "${product.name}"`,
              400
            );
          }
        }
      }

      const availableStock = variant ? variant.stockQuantity : product.stockQuantity;
            const stageLabel = stage1Option
        ? stageSelections && stageSelections.length > 0
          ? `${stage1Option.label} — ${stageSelections.map((s) => {
              const opt = stageOptionsMap.get(s.optionId);
              return opt ? `${opt.label} ×${s.quantity}` : '';
            }).filter(Boolean).join(', ')}`
          : stage1Option.label
        : null;
      const displayName = variant
        ? `${product.name} (${variant.label})`
        : stageLabel
        ? `${product.name} (${stageLabel})`
        : product.name;
      if (!stageSelections?.length && availableStock < (stockNeed.get(stockKey(input)) ?? input.quantity)) {
        throw new AppError(`Only ${availableStock} left of "${displayName}"`, 400);
      }

      const price = stage1Option?.priceOverride != null
        ? Number(stage1Option.priceOverride)
        : Number(variant ? variant.price : product.price);
      const lineTotal = Math.round(price * input.quantity * 100) / 100;
      subtotal = Math.round((subtotal + lineTotal) * 100) / 100;

      return {
        productId: product.id,
        variantId: variant?.id ?? null,
        stageSelections,
        stageStockTaken: stageSelections?.length
          ? stageSelections.map((s) => ({ optionId: s.optionId, quantity: s.quantity * input.quantity }))
          : null,
        categoryId: product.categoryId,
        productName: product.name,
        isPersonalizable: product.isPersonalizable,
        giftCard: input.giftCard ?? null,
        name: displayName,
        sku: variant?.sku ?? product.sku,
        imageUrl: variant?.imageUrl ?? product.images[0]?.url ?? null,
        price,
        /** What one unit costs the shop: pack, then option, then product; null if unknown. */
        unitCost: resolveUnitCost({
          pack: stage1Option?.costPrice == null ? null : Number(stage1Option.costPrice),
          variant: variant?.costPrice == null ? null : Number(variant.costPrice),
          product: product.costPrice == null ? null : Number(product.costPrice),
        }),
        unitPackaging: resolveUnitPackaging({
          pack: stage1Option?.packagingCost == null ? null : Number(stage1Option.packagingCost),
          variant: variant?.packagingCost == null ? null : Number(variant.packagingCost),
          product: product.packagingCost == null ? null : Number(product.packagingCost),
        }),
        quantity: input.quantity,
        lineTotal,
        stockBefore: availableStock,
        lowStockAlert: product.lowStockAlert,
        shippingCost: (product as any).shippingCost === null || (product as any).shippingCost === undefined
          ? null
          : Number((product as any).shippingCost),
      };
    });
    return { subtotal, items: priced };
  }

  private async resolveShipping(
    user: AuthUser | null,
    input: CheckoutInput
  ): Promise<Required<Pick<CheckoutShippingInput, 'fullName' | 'phone' | 'email' | 'addressLine1' | 'city' | 'district'>> & CheckoutShippingInput> {
    if (input.addressId && user) {
      const address = await prisma.address.findFirst({
        where: { id: input.addressId, userId: user.id },
      });
      if (!address) throw new AppError('Address not found', 400);
      return {
        fullName: address.fullName,
        phone: address.phone,
        email: user.email ?? input.shippingAddress?.email ?? '',
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        city: address.city,
        district: address.district,
        postalCode: address.postalCode,
        country: address.country,
      };
    }
    if (input.shippingAddress) {
      const s = input.shippingAddress;
      return {
        fullName: s.fullName,
        phone: s.phone,
        email: s.email,
        addressLine1: s.addressLine1,
        addressLine2: s.addressLine2 ?? null,
        city: s.city,
        district: s.district,
        postalCode: s.postalCode ?? null,
        country: s.country ?? 'Sri Lanka',
      };
    }
    throw new AppError('Shipping address is required', 400);
  }

  /**
   * Adds an address typed at checkout to the customer's address book, so the
   * next checkout can pick it instead of retyping. Skips one already saved
   * (same street, city and phone); the first saved address becomes default.
   */
  private async saveCheckoutAddress(
    userId: string,
    shipping: Awaited<ReturnType<OrderService['resolveShipping']>>
  ): Promise<void> {
    const existing = await prisma.address.findMany({
      where: { userId },
      select: { addressLine1: true, city: true, phone: true },
    });
    const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');
    const duplicate = existing.some(
      (a) =>
        norm(a.addressLine1) === norm(shipping.addressLine1) &&
        norm(a.city) === norm(shipping.city) &&
        norm(a.phone) === norm(shipping.phone)
    );
    if (duplicate) return;
    await prisma.address.create({
      data: {
        userId,
        fullName: shipping.fullName,
        phone: shipping.phone,
        addressLine1: shipping.addressLine1,
        addressLine2: shipping.addressLine2 ?? null,
        city: shipping.city,
        district: shipping.district,
        postalCode: shipping.postalCode ?? null,
        country: shipping.country ?? 'Sri Lanka',
        isDefault: existing.length === 0,
      },
    });
  }

  /** The account an email already belongs to, if any: the one a guest order is filed under. */
  private async accountIdForEmail(email: string): Promise<string | null> {
    const existing = await prisma.userProfile.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true },
    });
    return existing?.id ?? null;
  }

  private async autoProvisionAccount(
    email: string,
    fullName: string
  ): Promise<{ userId: string; created: boolean; emailSent: boolean }> {
    const existing = await prisma.userProfile.findUnique({
      where: { email: email.toLowerCase() },
    });
    if (existing) {
      return { userId: existing.id, created: false, emailSent: false };
    }
    const newProfile = await prisma.userProfile.create({
      data: {
        id: randomUUID(),
        email: email.toLowerCase(),
        fullName,
      },
    });
    return { userId: newProfile.id, created: true, emailSent: false };
  }

  /** Emails the shop when a line takes a product to or below its low-stock level. */
  async sendLowStockAlerts(
    items: Array<{
      name: string;
      sku: string;
      quantity: number;
      stockBefore: number;
      lowStockAlert: number;
    }>
  ): Promise<void> {
    const newlyCrossed = items
      .filter(
        (item) =>
          item.stockBefore > item.lowStockAlert &&
          item.stockBefore - item.quantity <= item.lowStockAlert
      )
      .map((item) => ({
        name: item.name,
        sku: item.sku,
        stockQuantity: item.stockBefore - item.quantity,
        threshold: item.lowStockAlert,
      }));
    if (newlyCrossed.length === 0) return;
    const settings = await prisma.adminSettings.findUnique({ where: { id: 'singleton' } });
    const to = settings?.supportEmail;
    if (!to) {
      logger.info({ items: newlyCrossed }, 'Low stock detected but no supportEmail configured — alert skipped');
      return;
    }
    await this.emailService.sendLowStockAlert(to, newlyCrossed);
  }

  private async sendPostCheckoutEmails(order: OrderDto, createdAccount: boolean): Promise<void> {
    const ctx = {
      orderNumber: order.orderNumber,
      customerName: order.ship.fullName,
      total: order.total,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      shippingAmount: order.shippingAmount,
      currency: order.currency,
      items: order.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        lineTotal: item.lineTotal,
        details: item.giftCard ? giftCardSummary(item.giftCard) : [],
      })),
      ship: order.ship,
      webBaseUrl: env.WEB_BASE_URL,
    };

    await this.emailService.sendOrderConfirmation(order.ship.email, ctx);

    if (order.paymentMethod === 'BANK_TRANSFER') {
      const settings = await prisma.adminSettings.findUnique({ where: { id: 'singleton' } });
      await this.emailService.sendBankTransferInstructions(order.ship.email, ctx, {
        bankAccountName: settings?.bankAccountName ?? null,
        bankName: settings?.bankName ?? null,
        bankBranch: settings?.bankBranch ?? null,
        bankAccountNumber: settings?.bankAccountNumber ?? null,
        whatsappNumber: settings?.whatsappNumber ?? null,
        deadlineDays: settings?.bankTransferDeadlineDays ?? 1,
      });
    }

    if (createdAccount) {
      const token = randomUUID();
      const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
      await prisma.passwordResetToken.create({
        data: {
          email: order.ship.email.toLowerCase(),
          token,
          expiresAt,
        },
      });
      const resetUrl = `${env.WEB_BASE_URL}/reset-password?token=${token}`;
      await this.emailService.sendWelcomeGuest(order.ship.email, {
        fullName: order.ship.fullName,
        loginUrl: resetUrl,
      });
    }
  }

  private toDto(row: FullOrderRow): OrderDto {
    return {
      id: row.id,
      orderNumber: row.orderNumber,
      status: row.status,
      paymentMethod: row.paymentMethod,
      paymentStatus: row.paymentStatus,
      paymentAttempts: row.paymentAttempts,
      subtotal: Number(row.subtotal),
      discountAmount: Number(row.discountAmount),
      shippingAmount: Number(row.shippingAmount),
      total: Number(row.total),
      currency: row.currency,
      couponCode: row.couponCode,
      ship: {
        fullName: row.shipFullName,
        phone: row.shipPhone,
        email: row.shipEmail,
        addressLine1: row.shipAddressLine1,
        addressLine2: row.shipAddressLine2,
        city: row.shipCity,
        district: row.shipDistrict,
        postalCode: row.shipPostalCode,
        country: row.shipCountry,
      },
      notes: row.notes,
      trackingNumber: row.trackingNumber ?? null,
      items: row.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        variantId: item.variantId,
        productSlug: item.product?.slug ?? null,
        name: item.name,
        imageUrl: item.imageUrl,
        price: Number(item.price),
        quantity: item.quantity,
        lineTotal: Number(item.lineTotal),
        stageOptionIds: item.stageOptionIds ?? [],
        giftCard: parseStoredGiftCard(item.giftCard),
      })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
