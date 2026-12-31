import { NextFunction, Request, Response } from 'express';
import { OrderService } from '../services/OrderService';
import { PromotionsService } from '../services/PromotionsService';
import { courierTrackingService } from '../services/CourierTrackingService';
import { AppError } from '../lib/AppError';
import type { CheckoutInput, CartPreviewInput, CouponValidateInput } from '../types/accountSchemas';

export class OrderController {
  constructor(
    private orderService = new OrderService(),
    private promotionsService = new PromotionsService(),
    private trackingService = courierTrackingService
  ) { }

  checkout = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = res.locals.body as CheckoutInput;
      const result = await this.orderService.checkout(req.user ?? null, body, {
        ip: req.ip,
        userAgent: req.get('user-agent') ?? null,
        fbp: body.meta?.fbp ?? null,
        fbc: body.meta?.fbc ?? null,
      });
      res.status(201).json({ data: result });
    } catch (error) {
      next(error);
    }
  };

  /**
   * The customer a coupon is checked for: the logged-in user, or for a guest
   * the account their checkout email already has, as the order itself does.
   */
  private async couponCustomer(req: Request, email?: string | null): Promise<string | null> {
    if (req.user) return req.user.id;
    return email ? this.orderService.accountIdForEmail(email) : null;
  }

  validateCoupon = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { code, subtotal, email } = res.locals.body as CouponValidateInput;
      const result = await this.promotionsService.applyCoupon(
        await this.couponCustomer(req, email),
        code,
        subtotal
      );
      res.json({
        data: {
          code: result.code,
          type: result.type,
          discountAmount: result.amount,
          description: result.description,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  preview = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = res.locals.body as CartPreviewInput;
      // Priced exactly like the order itself, packs and options included.
      const customer = body.couponCode ? await this.couponCustomer(req, body.email) : (req.user?.id ?? null);
      const quote = await this.orderService.quote(customer, body.items, body.couponCode);
      const { pricing } = quote;
      res.json({
        data: {
          subtotal: pricing.subtotal,
          shippingAmount: quote.shippingAmount,
          freeShippingThreshold: quote.freeShippingThreshold,
          autoDiscountAmount: pricing.autoDiscountAmount,
          quantityDiscountAmount: pricing.quantityDiscountAmount,
          spendThresholdDiscountAmount: pricing.spendThresholdDiscountAmount,
          couponDiscountAmount: pricing.couponDiscountAmount,
          totalDiscount: pricing.totalDiscount,
          coupon: pricing.coupon
            ? {
              code: pricing.coupon.code,
              type: pricing.coupon.type,
              discountAmount: pricing.coupon.amount,
              description: pricing.coupon.description,
            }
            : null,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orders = await this.orderService.listForUser(req.user!);
      res.json({ data: orders });
    } catch (error) {
      next(error);
    }
  };

  getByNumber = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { orderNumber } = req.params;
      const order = await this.orderService.getForUserByNumber(req.user!, orderNumber);
      res.json({ data: order });
    } catch (error) {
      next(error);
    }
  };

  tracking = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const order = await this.orderService.getForUserByNumber(req.user!, req.params.orderNumber);
      if (!order.trackingNumber) throw new AppError('This order has no tracking number yet', 404);
      const tracking = await this.trackingService.track(order.trackingNumber, order.ship.phone);
      res.json({ data: tracking });
    } catch (error) {
      next(error);
    }
  };
}