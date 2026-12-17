import { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/AppError';
import { AdminManualOrderService } from '../services/AdminManualOrderService';
import { AdminOrderService } from '../services/AdminOrderService';
import { GiftCardPdfService } from '../services/GiftCardPdfService';
import { InvoiceService } from '../services/InvoiceService';
import { courierTrackingService } from '../services/CourierTrackingService';
import type {
  BankPaymentActionInput,
  ManualOrderInput,
  OrderShippingUpdateInput,
  OrderStatusUpdateInput,
  OrderTrackingUpdateInput,
} from '../types/adminSchemas';
export class AdminOrderController {
  constructor(
    private orderService = new AdminOrderService(),
    private invoiceService = new InvoiceService(),
    private trackingService = courierTrackingService,
    private giftCardPdfService = new GiftCardPdfService(),
    private manualOrderService = new AdminManualOrderService(),
  ) {}

  /** An order staff add by hand, from WhatsApp, Facebook, a phone call or the shop. */
  create = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) throw new AppError('Authentication required', 401);
      const result = await this.manualOrderService.create(
        req.user,
        res.locals.body as ManualOrderInput,
      );
      res.status(201).json({ data: result });
    } catch (error) {
      next(error);
    }
  };

  /** Name, email and address from a customer's latest order, by phone or email. */
  customerLookup = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 200) : '';
      const data = await this.manualOrderService.lookupCustomer(q);
      res.json({ data });
    } catch (error) {
      next(error);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const paymentMethod =
        typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod : undefined;
      const needsTracking = req.query.needsTracking === '1';
      const search = typeof req.query.q === 'string' ? req.query.q : undefined;
      const channel = typeof req.query.channel === 'string' ? req.query.channel : undefined;
      if (typeof req.query.page === 'string') {
        const num = (v: unknown) =>
          typeof v === 'string' ? Number.parseInt(v, 10) || undefined : undefined;
        const data = await this.orderService.listPage({
          status,
          paymentMethod,
          needsTracking,
          search,
          channel,
          page: num(req.query.page),
          pageSize: num(req.query.pageSize),
        });
        res.json({ data });
        return;
      }
      const limit =
        typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : undefined;
      const rows = await this.orderService.list({
        status,
        paymentMethod,
        needsTracking,
        search,
        limit,
      });
      res.json({ data: rows });
    } catch (error) {
      next(error);
    }
  };

  get = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const row = await this.orderService.getByNumber(req.params.orderNumber);
      res.json({ data: row });
    } catch (error) {
      next(error);
    }
  };

  tracking = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const order = await this.orderService.getByNumber(req.params.orderNumber);
      if (!order.trackingNumber) throw new AppError('This order has no tracking number yet', 404);
      const tracking = await this.trackingService.track(order.trackingNumber, order.ship.phone);
      res.json({ data: tracking });
    } catch (error) {
      next(error);
    }
  };

  updateStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) throw new AppError('Authentication required', 401);
      const body = res.locals.body as OrderStatusUpdateInput;
      const row = await this.orderService.updateStatus(
        req.params.id,
        body.status,
        req.user,
        body.note ?? null,
      );
      res.json({ data: row });
    } catch (error) {
      next(error);
    }
  };

  updateShipping = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) throw new AppError('Authentication required', 401);
      const body = res.locals.body as OrderShippingUpdateInput;
      const row = await this.orderService.updateShipping(req.params.id, body, req.user);
      res.json({ data: row });
    } catch (error) {
      next(error);
    }
  };

  bankConfirm = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) throw new AppError('Authentication required', 401);
      const row = await this.orderService.confirmBankPayment(req.params.id, req.user);
      res.json({ data: row });
    } catch (error) {
      next(error);
    }
  };

  bankCancel = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) throw new AppError('Authentication required', 401);
      const body = res.locals.body as BankPaymentActionInput;
      const row = await this.orderService.cancelBankPayment(
        req.params.id,
        req.user,
        body?.note ?? null,
      );
      res.json({ data: row });
    } catch (error) {
      next(error);
    }
  };

  invoice = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const order = await this.orderService.getForInvoice(req.params.orderNumber);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="invoice-${order.orderNumber}.pdf"`);
      this.invoiceService.streamInvoice(order, res);
    } catch (error) {
      next(error);
    }
  };

  packingSlip = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const order = await this.orderService.getForInvoice(req.params.orderNumber);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="packing-slip-${order.orderNumber}.pdf"`,
      );
      this.invoiceService.streamPackingSlip(order, res);
    } catch (error) {
      next(error);
    }
  };

  giftCards = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const order = await this.orderService.getForInvoice(req.params.orderNumber);
      const design = typeof req.query.design === 'string' ? req.query.design : undefined;
      this.giftCardPdfService.streamCards(order, res, design);
    } catch (error) {
      next(error);
    }
  };

  updateTracking = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) throw new AppError('Authentication required', 401);
      const body = res.locals.body as OrderTrackingUpdateInput;
      const row = await this.orderService.updateTracking(
        req.params.id,
        body.trackingNumber ?? null,
        req.user,
      );
      res.json({ data: row });
    } catch (error) {
      next(error);
    }
  };
}
