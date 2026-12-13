import { Router, type NextFunction, type Request, type Response } from 'express';
import { optionalAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { metaConversions } from '../services/MetaConversionsService';
import { type MetaEventBody, metaEventSchema } from '../types/metaSchemas';

export const metaRouter = Router();

/** Browser shopping events, copied to Meta from the server (see MetaConversionsService). */
metaRouter.post(
  '/events',
  optionalAuth,
  validateBody(metaEventSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = res.locals.body as MetaEventBody;
      // Answer at once; the browser does not wait for Meta.
      res.status(202).json({ data: { accepted: true } });
      if (req.user && req.user.role !== 'customer') return; // staff testing the shop
      await metaConversions.send({
        eventName: body.eventName,
        eventId: body.eventId,
        value: body.value,
        contents: body.contents,
        contentName: body.contentName,
        context: {
          ip: req.ip,
          userAgent: req.get('user-agent') ?? null,
          fbp: body.fbp,
          fbc: body.fbc,
          sourceUrl: body.sourceUrl,
        },
        customer: req.user ? { email: req.user.email, externalId: req.user.id } : undefined,
      });
    } catch (error) {
      next(error);
    }
  }
);
