'use client';

import { apiClient } from './apiClient';
import type {
  BankTransferInfo,
  CheckoutInput,
  CheckoutResult,
  CouponValidation,
  CourierTracking,
  Order,
  PayHereStartFields,
  Product,
} from '@/types/catalog';
import type { StageSelection } from '@/stores/cartStore';

export interface CartPreviewResult {
  subtotal: number;
  shippingAmount: number;
  freeShippingThreshold: number;
  autoDiscountAmount: number;
  quantityDiscountAmount: number;
  spendThresholdDiscountAmount: number;
  couponDiscountAmount: number;
  totalDiscount: number;
  coupon: CouponValidation | null;
}

export const storefrontApi = {
  placeOrder: (body: CheckoutInput, token: string | null) =>
    apiClient.post<CheckoutResult>('/api/v1/checkout', body, token),

  /**
   * Pass the token so a logged-in customer's own past use of the coupon is
   * checked, or a guest's email so their account's past use is.
   */
  validateCoupon: (body: { code: string; subtotal: number; email?: string | null }, token?: string | null) =>
    apiClient.post<CouponValidation>('/api/v1/checkout/validate-coupon', body, token),

  /** Prices the cart exactly as the order will be, so send each line as the cart holds it. */
  previewCart: (
    body: {
      items: Array<{
        productId: string;
        variantId?: string | null;
        stage1OptionId?: string | null;
        stageSelections?: StageSelection[] | null;
        quantity: number;
      }>;
      couponCode?: string | null;
      /** A guest's email, so a coupon they already used is refused here. */
      email?: string | null;
    },
    token: string | null
  ) => apiClient.post<CartPreviewResult>('/api/v1/checkout/preview', body, token),

  /** Products to suggest beside the cart; the list is small, so one page holds it. */
  listProducts: () => apiClient.get<Product[]>('/api/v1/products?limit=50', null),

  listOrders: (token: string | null) =>
    apiClient.get<Order[]>('/api/v1/account/orders', token),

  getOrderTracking: (orderNumber: string, token: string | null) =>
    apiClient.get<CourierTracking>(`/api/v1/account/orders/${orderNumber}/tracking`, token),

  getOrder: (orderNumber: string, token: string | null) =>
    apiClient.get<Order>(`/api/v1/account/orders/${orderNumber}`, token),

  /** `accessKey` (from checkout) lets a guest who is not logged in start payment. */
  startPayHere: (orderNumber: string, token: string | null, accessKey?: string | null) =>
    apiClient.post<PayHereStartFields>(
      `/api/v1/payments/payhere/start/${orderNumber}${keyQuery(accessKey)}`,
      {},
      token
    ),

  /** `accessKey` (from checkout) lets a guest who is not logged in see the bank details. */
  getBankTransfer: (orderNumber: string, token: string | null, accessKey?: string | null) =>
    apiClient.get<BankTransferInfo>(
      `/api/v1/payments/bank-transfer/${orderNumber}${keyQuery(accessKey)}`,
      token
    ),
};

function keyQuery(accessKey?: string | null): string {
  return accessKey ? `?key=${encodeURIComponent(accessKey)}` : '';
}