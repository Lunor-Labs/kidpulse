import { z } from 'zod';

const cookie = z.string().trim().max(200).nullable().optional();

/** Meta's _fbp and _fbc cookies, read by the browser and passed on. */
export const metaCookiesSchema = z.object({ fbp: cookie, fbc: cookie });

export const metaEventSchema = metaCookiesSchema.extend({
  eventName: z.enum(['AddToCart', 'InitiateCheckout']),
  eventId: z.string().trim().min(8).max(64),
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
