import { Router, json } from 'express';
import { prisma } from '../lib/prisma';
import { EmailService } from '../services/EmailService';
import { authenticate, requireRole, requireSuperAdmin } from '../middleware/auth';
import { adminActionLog } from '../middleware/adminActionLog';
import { validateBody } from '../middleware/validate';
import { AdminActionLogController } from '../controllers/AdminActionLogController';
import { AdminAnalyticsController } from '../controllers/AdminAnalyticsController';
import { MomentsGalleryController } from '../controllers/MomentsGalleryController';
import { AdminCategoryController } from '../controllers/AdminCategoryController';
import { AdminCostController } from '../controllers/AdminCostController';
import { AdminCouponController } from '../controllers/AdminCouponController';
import { AdminCustomerController } from '../controllers/AdminCustomerController';
import { AdminDiscountController } from '../controllers/AdminDiscountController';
import { AdminOrderController } from '../controllers/AdminOrderController';
import { AdminDashboardController } from '../controllers/AdminDashboardController';
import { AdminProductController } from '../controllers/AdminProductController';
import { AdminSettingsController } from '../controllers/AdminSettingsController';
import { AdminStaffController } from '../controllers/AdminStaffController';
import { HomeBannerController } from '../controllers/HomeBannerController';
import { ProductBannerController } from '../controllers/ProductBannerController';
import {
  adminSettingsSchema,
  autoDiscountUpsertSchema,
  bankPaymentActionSchema,
  bannerUpsertSchema,
  categoryUpsertSchema,
  costSettingsSchema,
  couponUpsertSchema,
  courierChargesSchema,
  expenseSchema,
  orderCostsSchema,
  productCostsSchema,
  imageUploadSchema,
  momentsGalleryItemSchema,
  orderShippingUpdateSchema,
  orderStatusUpdateSchema,
  orderTrackingUpdateSchema,
  productBannerUpsertSchema,
  productUpsertSchema,
  quantityDiscountUpsertSchema,
  reviewModerationSchema,
  spendThresholdUpsertSchema,
  manualOrderSchema,
  staffCreateSchema,
  staffUpdateSchema,
} from '../types/adminSchemas';

export const adminRouter = Router();

const categories = new AdminCategoryController();
const products = new AdminProductController();
const banners = new HomeBannerController();
const productBanners = new ProductBannerController();
const moments = new MomentsGalleryController();
const settings = new AdminSettingsController();
const orders = new AdminOrderController();
const dashboard = new AdminDashboardController();
const costs = new AdminCostController();
const coupons = new AdminCouponController();
const discounts = new AdminDiscountController();
const customers = new AdminCustomerController();
const analytics = new AdminAnalyticsController();
const staff = new AdminStaffController();
const actionLog = new AdminActionLogController();
const emailService = new EmailService();

adminRouter.use(authenticate, requireRole('staff', 'super_admin'), adminActionLog);

adminRouter.get('/dashboard', products.dashboard);
adminRouter.get('/dashboard/overview', dashboard.overview);
adminRouter.get('/dashboard/insights', dashboard.insights);
adminRouter.get('/dashboard/products', dashboard.products);
adminRouter.get('/dashboard/products.csv', dashboard.productsCsv);

adminRouter.get('/categories', categories.list);
adminRouter.get('/categories/:id', categories.get);
adminRouter.post('/categories', validateBody(categoryUpsertSchema), categories.create);
adminRouter.put('/categories/:id', validateBody(categoryUpsertSchema), categories.update);
adminRouter.delete('/categories/:id', categories.remove);

adminRouter.get('/banners', banners.listAdmin);
adminRouter.get('/banners/:id', banners.getAdmin);
adminRouter.post('/banners', validateBody(bannerUpsertSchema), banners.create);
adminRouter.put('/banners/:id', validateBody(bannerUpsertSchema), banners.update);
adminRouter.delete('/banners/:id', banners.remove);

adminRouter.get('/product-banners', productBanners.listAdmin);
adminRouter.get('/product-banners/:id', productBanners.getAdmin);
adminRouter.post(
  '/product-banners',
  validateBody(productBannerUpsertSchema),
  productBanners.create
);
adminRouter.put(
  '/product-banners/:id',
  validateBody(productBannerUpsertSchema),
  productBanners.update
);
adminRouter.delete('/product-banners/:id', productBanners.remove);

adminRouter.get('/moments', moments.listAdmin);
adminRouter.get('/moments/:id', moments.getAdmin);
adminRouter.post('/moments', validateBody(momentsGalleryItemSchema), moments.create);
adminRouter.put('/moments/:id', validateBody(momentsGalleryItemSchema), moments.update);
adminRouter.delete('/moments/:id', moments.remove);

adminRouter.get('/products', products.list);
adminRouter.get('/products/:id', products.get);
adminRouter.post('/products', validateBody(productUpsertSchema), products.create);
adminRouter.put('/products/:id', validateBody(productUpsertSchema), products.update);
adminRouter.delete('/products/:id', products.remove);

adminRouter.get('/orders', orders.list);
adminRouter.post('/orders', validateBody(manualOrderSchema), orders.create);
adminRouter.get('/orders/customer-lookup', orders.customerLookup);
adminRouter.get('/orders/:orderNumber', orders.get);

// Costs, profit and expenses: super admin only.
adminRouter.get('/costs/settings', requireSuperAdmin, costs.settings);
adminRouter.put('/costs/settings', requireSuperAdmin, validateBody(costSettingsSchema), costs.updateSettings);
adminRouter.get('/costs/products', requireSuperAdmin, costs.productCosts);
adminRouter.put('/costs/products', requireSuperAdmin, validateBody(productCostsSchema), costs.updateProductCosts);
adminRouter.get('/costs/history', requireSuperAdmin, costs.history);
adminRouter.get('/costs/courier', requireSuperAdmin, costs.courierCharges);
adminRouter.put('/costs/courier', requireSuperAdmin, validateBody(courierChargesSchema), costs.saveCourierCharges);
adminRouter.get('/costs/missing', requireSuperAdmin, costs.missing);
adminRouter.post('/costs/fill-missing', requireSuperAdmin, costs.fillMissing);
adminRouter.get('/costs/orders/:orderNumber', requireSuperAdmin, costs.orderCosts);
adminRouter.put('/costs/orders/:orderNumber', requireSuperAdmin, validateBody(orderCostsSchema), costs.updateOrderCosts);
adminRouter.get('/profit', requireSuperAdmin, costs.profitSummary);
adminRouter.get('/expenses', requireSuperAdmin, costs.listExpenses);
adminRouter.get('/expenses.csv', requireSuperAdmin, costs.expensesCsv);
adminRouter.post('/expenses', requireSuperAdmin, validateBody(expenseSchema), costs.createExpense);
adminRouter.put('/expenses/:id', requireSuperAdmin, validateBody(expenseSchema), costs.updateExpense);
adminRouter.delete('/expenses/:id', requireSuperAdmin, costs.removeExpense);
adminRouter.get('/orders/:orderNumber/tracking', orders.tracking);
adminRouter.get('/orders/:orderNumber/invoice.pdf', orders.invoice);
adminRouter.get('/orders/:orderNumber/packing-slip.pdf', orders.packingSlip);
adminRouter.get('/orders/:orderNumber/cards.pdf', orders.giftCards);
adminRouter.put(
  '/orders/:id/status',
  validateBody(orderStatusUpdateSchema),
  orders.updateStatus
);
adminRouter.put(
  '/orders/:id/shipping',
  validateBody(orderShippingUpdateSchema),
  orders.updateShipping
);
adminRouter.put(
  '/orders/:id/tracking',
  validateBody(orderTrackingUpdateSchema),
  orders.updateTracking
);
adminRouter.post('/orders/:id/payments/bank-confirm', orders.bankConfirm);
adminRouter.post(
  '/orders/:id/payments/bank-cancel',
  validateBody(bankPaymentActionSchema),
  orders.bankCancel
);

adminRouter.get('/coupons', coupons.list);
adminRouter.get('/coupons/:id', coupons.get);
adminRouter.post('/coupons', validateBody(couponUpsertSchema), coupons.create);
adminRouter.put('/coupons/:id', validateBody(couponUpsertSchema), coupons.update);
adminRouter.delete('/coupons/:id', coupons.remove);

adminRouter.get('/discounts/auto', discounts.listAuto);
adminRouter.post(
  '/discounts/auto',
  validateBody(autoDiscountUpsertSchema),
  discounts.createAuto
);
adminRouter.put(
  '/discounts/auto/:id',
  validateBody(autoDiscountUpsertSchema),
  discounts.updateAuto
);
adminRouter.delete('/discounts/auto/:id', discounts.removeAuto);

adminRouter.get('/discounts/quantity', discounts.listQuantity);
adminRouter.post(
  '/discounts/quantity',
  validateBody(quantityDiscountUpsertSchema),
  discounts.createQuantity
);
adminRouter.put(
  '/discounts/quantity/:id',
  validateBody(quantityDiscountUpsertSchema),
  discounts.updateQuantity
);
adminRouter.delete('/discounts/quantity/:id', discounts.removeQuantity);

adminRouter.get('/discounts/spend', discounts.listSpend);
adminRouter.post(
  '/discounts/spend',
  validateBody(spendThresholdUpsertSchema),
  discounts.createSpend
);
adminRouter.put(
  '/discounts/spend/:id',
  validateBody(spendThresholdUpsertSchema),
  discounts.updateSpend
);
adminRouter.delete('/discounts/spend/:id', discounts.removeSpend);

adminRouter.get('/customers', customers.list);
adminRouter.get('/customers/:id', customers.get);
adminRouter.delete('/reviews/:reviewId', customers.deleteReview);
adminRouter.patch(
  '/reviews/:reviewId',
  validateBody(reviewModerationSchema),
  customers.moderateReview
);

adminRouter.get('/analytics/sales', analytics.sales);
adminRouter.get('/analytics/sales.csv', analytics.salesCsv);
adminRouter.get('/analytics/bestsellers', analytics.bestSellers);
adminRouter.get('/analytics/bestsellers.csv', analytics.bestSellersCsv);
adminRouter.get('/analytics/customers', analytics.customers);
adminRouter.get('/analytics/customers.csv', analytics.customersCsv);

adminRouter.get('/settings', settings.get);
adminRouter.put('/settings', validateBody(adminSettingsSchema), settings.update);

adminRouter.get('/staff', requireSuperAdmin, staff.list);
adminRouter.post(
  '/staff',
  requireSuperAdmin,
  validateBody(staffCreateSchema),
  staff.create
);
adminRouter.put(
  '/staff/:id',
  requireSuperAdmin,
  validateBody(staffUpdateSchema),
  staff.update
);
adminRouter.delete('/staff/:id', requireSuperAdmin, staff.remove);

adminRouter.get('/action-log', requireSuperAdmin, actionLog.list);

adminRouter.post(
  '/uploads/image',
  json({ limit: '8mb' }),
  validateBody(imageUploadSchema),
  products.uploadImage
);

adminRouter.get('/newsletter/subscribers', async (_req, res) => {
  const subscribers = await prisma.newsletterSubscriber.findMany({
    where: { isActive: true },
    orderBy: { subscribedAt: 'desc' },
    select: { id: true, email: true, subscribedAt: true },
  });
  return res.json({ data: subscribers, total: subscribers.length });
});

adminRouter.get('/newsletter/subscribers/csv', async (_req, res) => {
  const subscribers = await prisma.newsletterSubscriber.findMany({
    where: { isActive: true },
    orderBy: { subscribedAt: 'desc' },
    select: { email: true, subscribedAt: true },
  });
  const csv = [
    'Email,Subscribed At',
    ...subscribers.map((s) => `${s.email},${s.subscribedAt.toISOString()}`),
  ].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="newsletter-subscribers.csv"');
  return res.send(csv);
});

adminRouter.post('/newsletter/send', async (req, res) => {
  const { subject, body } = req.body as { subject?: string; body?: string };
  if (!subject?.trim() || !body?.trim()) {
    return res.status(400).json({ error: 'Subject and body are required' });
  }
  try {
    const subscribers = await prisma.newsletterSubscriber.findMany({
      where: { isActive: true },
      select: { email: true },
    });
    if (subscribers.length === 0) {
      return res.json({ ok: true, sent: 0 });
    }
    const results = await Promise.allSettled(
      subscribers.map((s) => emailService.sendNewsletter(s.email, subject.trim(), body.trim()))
    );
    const sent = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.length - sent;
    console.log(`[newsletter/send] sent=${sent} failed=${failed}`);
    return res.json({ ok: true, sent, failed });
  } catch (err) {
    console.error('[newsletter/send] error:', err);
    return res.status(500).json({ error: 'Failed to send newsletter' });
  }
});