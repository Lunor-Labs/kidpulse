import { z } from 'zod';

// fbc carries Facebook's fbclid, which can be long. A bad value is dropped, never
// rejected: tracking must not stop a checkout.
const cookie = z.string().trim().max(1000).nullable().optional().catch(null);

/** Meta's _fbp and _fbc cookies, read by the browser and passed on. */
export const metaCookiesSchema = z.object({ fbp: cookie, fbc: cookie });

/** For checkout: anything wrong with the Meta details is ignored. */
export const checkoutMetaSchema = metaCookiesSchema.nullable().optional().catch(null);

export const metaEventSchema = metaCookiesSchema.extend({
  eventName: z.enum(['ViewContent', 'AddToCart', 'InitiateCheckout']),
  eventId: z.string().trim().min(8).max(64),
  contentName: z.string().trim().max(200).nullable().optional(),
  sourceUrl: z.string().trim().url().max(500).nullable().optional(),
  value: z.number().nonnegative().max(10_000_000),
  contents: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        quantity: z.number().int().min(1).max(999),
      })
    )
    .min(1)
    .max(50),
});

export type MetaEventBody = z.infer<typeof metaEventSchema>;
