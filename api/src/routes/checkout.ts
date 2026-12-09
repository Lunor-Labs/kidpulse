import { Router } from 'express';
import { optionalAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { OrderController } from '../controllers/OrderController';
import { checkoutSchema, couponValidateSchema, cartPreviewSchema } from '../types/accountSchemas';

export const checkoutRouter = Router();
const controller = new OrderController();

checkoutRouter.post(
  '/',
  optionalAuth,
  validateBody(checkoutSchema),
  controller.checkout
);
checkoutRouter.post(
  '/validate-coupon',
  // optionalAuth so a logged-in customer's own usage is checked on Apply,
  // not only later when they place the order.
  optionalAuth,
  validateBody(couponValidateSchema),
  controller.validateCoupon
);
checkoutRouter.post(
  '/preview',
  optionalAuth,
  validateBody(cartPreviewSchema),
  controller.preview
);