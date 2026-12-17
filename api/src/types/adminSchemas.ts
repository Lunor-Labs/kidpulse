import { z } from 'zod';
import { EXPENSE_CATEGORIES } from '../lib/costs';
import { cartItemSchema } from './accountSchemas';

const slugRule = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case');

export const categoryUpsertSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: slugRule,
  description: z.string().trim().max(2000).nullable().optional(),
  imageUrl: z.string().trim().url().nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
  metaTitle: z.string().trim().max(160).nullable().optional(),
  metaDescription: z.string().trim().max(320).nullable().optional(),
});

const imageInputSchema = z.object({
  url: z.string().trim().url(),
  altText: z.string().trim().max(200).nullable().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
});

const variantInputSchema = z.object({
  id: z.string().trim().min(1).nullable().optional(),
  label: z.string().trim().min(1).max(80),
  sku: z.string().trim().max(80).nullable().optional(),
  price: z.number().nonnegative().max(10_000_000),
  compareAtPrice: z.number().nonnegative().max(10_000_000).nullable().optional(),
  stockQuantity: z.number().int().min(0).max(1_000_000),
  imageUrl: z.string().trim().url().nullable().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});
export type VariantInput = z.infer<typeof variantInputSchema>;

export const stageOptionInputSchema = z.object({
  id: z.string().trim().min(1).nullable().optional(),
  label: z.string().trim().min(1).max(120),
  selectCount: z.number().int().min(1).max(20).nullable().optional(),
  priceOverride: z.number().nonnegative().max(10_000_000).nullable().optional(),
  stockQuantity: z.number().int().min(0).max(1_000_000).default(0),
  imageUrl: z.string().trim().url().nullable().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});
export type StageOptionInput = z.infer<typeof stageOptionInputSchema>;

export const variantStageInputSchema = z.object({
  id: z.string().trim().min(1).nullable().optional(),
  stageOrder: z.number().int().min(0).max(1),
  label: z.string().trim().min(1).max(80),
  maxSelect: z.number().int().min(1).max(20).default(1),
  options: z.array(stageOptionInputSchema).max(50).default([]),
});
export type VariantStageInput = z.infer<typeof variantStageInputSchema>;

export const productUpsertSchema = z.object({
  name: z.string().trim().min(1).max(200),
  slug: slugRule,
  description: z.string().trim().min(1).max(50000),
  price: z.number().nonnegative().max(10_000_000),
  compareAtPrice: z.number().nonnegative().max(10_000_000).nullable().optional(),
  sku: z.string().trim().min(1).max(80),
  stockQuantity: z.number().int().min(0).max(1_000_000),
  lowStockAlert: z.number().int().min(0).max(1_000_000).optional(),
  shippingCost: z.number().nonnegative().max(10_000_000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  ageRangeMin: z.number().int().min(0).max(18).nullable().optional(),
  ageRangeMax: z.number().int().min(0).max(18).nullable().optional(),
  isFeatured: z.boolean().optional(),
  isBestSeller: z.boolean().optional(),
  isActive: z.boolean().optional(),
  metaTitle: z.string().trim().max(160).nullable().optional(),
  metaDescription: z.string().trim().max(320).nullable().optional(),
  categoryId: z.string().trim().min(1),
  additionalCategoryIds: z.array(z.string().trim().min(1)).default([]),
  images: z.array(imageInputSchema).max(12).default([]),
  variants: z.array(variantInputSchema).max(30).default([]),
  hasMultiStageVariants: z.boolean().optional(),
  isPersonalizable: z.boolean().optional(),
  variantStages: z.array(variantStageInputSchema).max(2).default([]),
});

export const bannerUpsertSchema = z.object({
  eyebrow: z.string().trim().max(80).nullable().optional(),
  headline: z.string().trim().min(1).max(160),
  subheadline: z.string().trim().max(280).nullable().optional(),
  imageUrl: z.string().trim().url(),
  ctaLabel: z.string().trim().max(40).nullable().optional(),
  ctaHref: z.string().trim().max(400).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});
export type BannerUpsertInput = z.infer<typeof bannerUpsertSchema>;

export const productBannerUpsertSchema = z.object({
  productId: z.string().trim().min(1).nullable().optional(),
  eyebrow: z.string().trim().max(80).nullable().optional(),
  headline: z.string().trim().min(1).max(160),
  subheadline: z.string().trim().max(280).nullable().optional(),
  imageUrl: z.string().trim().url().nullable().optional(),
  ctaLabel: z.string().trim().max(40).nullable().optional(),
  ctaHref: z.string().trim().max(400).nullable().optional(),
  gradient: z.string().trim().max(400).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});
export type ProductBannerUpsertInput = z.infer<typeof productBannerUpsertSchema>;

export const couponUpsertSchema = z.object({
  code: z.string().trim().min(1).max(40),
  description: z.string().trim().max(280).nullable().optional(),
  type: z.enum(['FIXED', 'PERCENT']),
  value: z.number().nonnegative().max(1_000_000),
  minSubtotal: z.number().nonnegative().max(10_000_000).nullable().optional(),
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().optional(),
  perCustomerLimit: z.number().int().min(1).max(1_000).nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  isActive: z.boolean().optional(),
});
export type CouponUpsertInput = z.infer<typeof couponUpsertSchema>;

export const autoDiscountUpsertSchema = z.object({
  name: z.string().trim().min(1).max(120),
  categoryId: z.string().trim().min(1),
  type: z.enum(['FIXED', 'PERCENT']),
  value: z.number().nonnegative().max(1_000_000),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  isActive: z.boolean().optional(),
});
export type AutoDiscountUpsertInput = z.infer<typeof autoDiscountUpsertSchema>;

export const quantityDiscountUpsertSchema = z.object({
  name: z.string().trim().min(1).max(120),
  productId: z.string().trim().min(1).nullable().optional(),
  minQuantity: z.number().int().min(2).max(1_000),
  type: z.enum(['FIXED', 'PERCENT']),
  value: z.number().nonnegative().max(1_000_000),
  isActive: z.boolean().optional(),
});
export type QuantityDiscountUpsertInput = z.infer<typeof quantityDiscountUpsertSchema>;

export const spendThresholdUpsertSchema = z.object({
  name: z.string().trim().min(1).max(120),
  minSubtotal: z.number().nonnegative().max(10_000_000),
  type: z.enum(['FIXED', 'PERCENT']),
  value: z.number().nonnegative().max(1_000_000),
  isActive: z.boolean().optional(),
});
export type SpendThresholdUpsertInput = z.infer<typeof spendThresholdUpsertSchema>;

export const adminSettingsSchema = z.object({
  bankAccountName: z.string().trim().max(120).nullable().optional(),
  bankName: z.string().trim().max(120).nullable().optional(),
  bankBranch: z.string().trim().max(120).nullable().optional(),
  bankAccountNumber: z.string().trim().max(64).nullable().optional(),
  whatsappNumber: z.string().trim().max(32).nullable().optional(),
  bankTransferDeadlineDays: z.number().int().min(1).max(30).optional(),
  supportEmail: z.string().trim().email().nullable().optional(),
  defaultShippingCost: z.number().nonnegative().max(10_000_000).optional(),
  freeShippingThreshold: z.number().nonnegative().max(10_000_000).optional(),
  newsletterHeading: z.string().trim().max(120).nullable().optional(),
  newsletterSubtext: z.string().trim().max(280).nullable().optional(),
  newsletterDiscountPct: z.number().int().min(1).max(100).nullable().optional(),
});
export type AdminSettingsInput = z.infer<typeof adminSettingsSchema>;

export const orderStatusUpdateSchema = z.object({
  status: z.enum([
    'PENDING_PAYMENT',
    'PROCESSING',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
    'FAILED',
  ]),
  note: z.string().trim().max(500).nullable().optional(),
});
export type OrderStatusUpdateInput = z.infer<typeof orderStatusUpdateSchema>;

export const orderShippingUpdateSchema = z.object({
  shipFullName: z.string().trim().min(1).max(120).optional(),
  shipPhone: z.string().trim().min(6).max(32).optional(),
  shipAddressLine1: z.string().trim().min(1).max(200).optional(),
  shipAddressLine2: z.string().trim().max(200).nullable().optional(),
  shipCity: z.string().trim().min(1).max(80).optional(),
  shipDistrict: z.string().trim().min(1).max(80).optional(),
  shipPostalCode: z.string().trim().max(20).nullable().optional(),
  shipCountry: z.string().trim().min(1).max(80).optional(),
});
export type OrderShippingUpdateInput = z.infer<typeof orderShippingUpdateSchema>;

export const orderTrackingUpdateSchema = z.object({
  trackingNumber: z.string().trim().max(100).nullable().optional(),
});
export type OrderTrackingUpdateInput = z.infer<typeof orderTrackingUpdateSchema>;

export const bankPaymentActionSchema = z.object({
  note: z.string().trim().max(500).nullable().optional(),
});
export type BankPaymentActionInput = z.infer<typeof bankPaymentActionSchema>;

export const reviewModerationSchema = z.object({
  isApproved: z.boolean(),
});
export type ReviewModerationInput = z.infer<typeof reviewModerationSchema>;

export const staffCreateSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(12).max(200),
  fullName: z.string().trim().max(160).nullable().optional(),
  role: z.enum(['staff', 'super_admin']),
});
export type StaffCreateInput = z.infer<typeof staffCreateSchema>;

export const staffUpdateSchema = z.object({
  role: z.enum(['staff', 'super_admin']),
  isActive: z.boolean().optional(),
});
export type StaffUpdateInput = z.infer<typeof staffUpdateSchema>;

export const imageUploadSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  contentType: z
    .string()
    .trim()
    .regex(/^image\/(png|jpe?g|webp|gif)$/i, 'Unsupported image type'),
  dataBase64: z
    .string()
    .trim()
    .min(1)
    .max(6_000_000, 'Image is too large (max ~4MB)'),
  folder: z.enum(['products', 'categories', 'banners', 'product-banners']).default('products'),
});

export const momentsGalleryItemSchema = z.object({
  imageUrl: z.string().trim().url(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});
export type MomentsGalleryItemInput = z.infer<typeof momentsGalleryItemSchema>;

export type CategoryUpsertInput = z.infer<typeof categoryUpsertSchema>;
export type ProductUpsertInput = z.infer<typeof productUpsertSchema>;
export type ImageUploadInput = z.infer<typeof imageUploadSchema>;

/** Channels staff can add an order from; website orders come through checkout. */
export const MANUAL_ORDER_CHANNELS = [
  'WHATSAPP',
  'FACEBOOK',
  'INSTAGRAM',
  'PHONE',
  'IN_PERSON',
  'OTHER',
] as const;

/** How the customer paid, or will pay, for an order staff add by hand. */
export const MANUAL_PAYMENT_METHODS = ['COD', 'BANK_TRANSFER', 'CASH', 'CARD'] as const;

const manualOrderLineSchema = cartItemSchema.extend({
  /** Leave out to charge the catalogue price; set for an agreed price. */
  unitPrice: z.number().nonnegative().max(1_000_000).nullable().optional(),
  /** What was agreed for this line, e.g. "dinosaur theme, 15 pieces"; added to the item name. */
  details: z.string().trim().max(120).nullable().optional(),
  /** What this line cost the shop, e.g. a custom kit; super admin only. Leave out for the catalogue cost. */
  unitCost: z.number().nonnegative().max(10_000_000).nullable().optional(),
});

export const manualOrderSchema = z
  .object({
    channel: z.enum(MANUAL_ORDER_CHANNELS),
    customer: z.object({
      fullName: z.string().trim().min(1).max(120),
      phone: z.string().trim().min(6).max(20),
      email: z
        .union([z.literal(''), z.email().max(200)])
        .nullable()
        .optional()
        .transform((v) => (v ? v.trim().toLowerCase() : null)),
    }),
    /** DELIVERY sends a parcel to the address; PICKUP is handed over in person. */
    fulfilment: z.enum(['DELIVERY', 'PICKUP']),
    address: z
      .object({
        addressLine1: z.string().trim().min(1).max(200),
        addressLine2: z.string().trim().max(200).nullable().optional(),
        city: z.string().trim().min(1).max(80),
        district: z.string().trim().min(1).max(80),
        postalCode: z.string().trim().max(20).nullable().optional(),
      })
      .nullable()
      .optional(),
    items: z.array(manualOrderLineSchema).min(1).max(50),
    discountAmount: z.number().min(0).max(10_000_000).default(0),
    shippingAmount: z.number().min(0).max(100_000).default(0),
    paymentMethod: z.enum(MANUAL_PAYMENT_METHODS),
    paid: z.boolean(),
    status: z.enum(['PENDING', 'PENDING_PAYMENT', 'PROCESSING', 'SHIPPED', 'DELIVERED']),
    /** When the customer actually ordered, if it is being entered later. */
    placedAt: z.iso.datetime({ offset: true }).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    sendConfirmation: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.fulfilment === 'DELIVERY' && !v.address) {
      ctx.addIssue({ code: 'custom', path: ['address'], message: 'Delivery address is required' });
    }
    if (v.paid && v.status === 'PENDING_PAYMENT') {
      ctx.addIssue({
        code: 'custom',
        path: ['status'],
        message: 'A paid order cannot be waiting for payment',
      });
    }
    if (v.sendConfirmation && !v.customer.email) {
      ctx.addIssue({
        code: 'custom',
        path: ['sendConfirmation'],
        message: 'Add an email to send a confirmation',
      });
    }
  });
export type ManualOrderInput = z.infer<typeof manualOrderSchema>;

// ---------- Costs (super admin only) ----------

const cost = z.number().nonnegative().max(10_000_000);

export const costSettingsSchema = z
  .object({
    payhereFeePercent: z.number().min(0).max(100),
    codFee: cost,
    courierCost: cost,
    packagingCost: cost,
    giftCardCost: cost,
  })
  .partial();
export type CostSettingsInput = z.infer<typeof costSettingsSchema>;

export const productCostsSchema = z.object({
  changes: z
    .array(
      z.object({
        type: z.enum(['PRODUCT', 'VARIANT', 'PACK']),
        id: z.string().trim().min(1).max(64),
        /** Which cost: what the item costs, or its own packaging. */
        field: z.enum(['costPrice', 'packagingCost']).default('costPrice'),
        /** Null clears it. */
        value: cost.nullable(),
      }),
    )
    .min(1)
    .max(500),
});
export type ProductCostsInput = z.infer<typeof productCostsSchema>;

export const orderCostsSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        unitCost: cost.nullable(),
        addOnCost: cost.optional(),
        unitPackaging: cost.optional(),
      }),
    )
    .max(100)
    .optional(),
  packagingCost: cost.optional(),
  courierCost: cost.optional(),
  courierCostActual: z.boolean().optional(),
  paymentFee: cost.optional(),
  paymentFeeActual: z.boolean().optional(),
});
export type OrderCostsInput = z.infer<typeof orderCostsSchema>;

export const courierChargesSchema = z.object({
  orders: z
    .array(
      z.object({
        orderNumber: z.string().trim().min(1).max(40),
        courierCost: cost,
        /** COD orders only: the actual COD fee. */
        paymentFee: cost.optional(),
      }),
    )
    .min(1)
    .max(200),
});
export type CourierChargesInput = z.infer<typeof courierChargesSchema>;

export const expenseSchema = z.object({
  spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().trim().min(1, 'Add a description').max(200),
  amount: z.number().positive('Enter an amount').max(100_000_000),
});
export type ExpenseInput = z.infer<typeof expenseSchema>;
