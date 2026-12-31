import { Router } from 'express';
import { prisma } from '../lib/prisma';

export const deliveryRouter = Router();

/**
 * The delivery charge and free-delivery threshold from admin Settings, for the
 * shop's "Free delivery over …" lines. Checkout applies the same values.
 */
deliveryRouter.get('/', async (_req, res, next) => {
  try {
    const settings = await prisma.adminSettings.findUnique({
      where: { id: 'singleton' },
      select: { defaultShippingCost: true, freeShippingThreshold: true },
    });
    res.set('Cache-Control', 'public, max-age=60');
    res.json({
      data: {
        defaultShippingCost: Number(settings?.defaultShippingCost ?? 350),
        freeShippingThreshold: Number(settings?.freeShippingThreshold ?? 5000),
      },
    });
  } catch (error) {
    next(error);
  }
});
