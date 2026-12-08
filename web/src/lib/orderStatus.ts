/** Admin-facing labels and badge colours for order statuses. */
export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING: 'New (COD)',
  PENDING_PAYMENT: 'Pending payment',
  PROCESSING: 'Processing',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
};

export const ORDER_STATUS_TONE: Record<string, string> = {
  PENDING: 'bg-brand-sky-deep/15 text-brand-sky-deep',
  PENDING_PAYMENT: 'bg-brand-gold-deep/15 text-brand-gold-deep',
  PROCESSING: 'bg-brand-indigo/15 text-brand-indigo',
  SHIPPED: 'bg-brand-olive/15 text-brand-olive',
  DELIVERED: 'bg-brand-olive/25 text-brand-olive',
  CANCELLED: 'bg-brand-berry/15 text-brand-berry',
  FAILED: 'bg-brand-berry/15 text-brand-berry',
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  COD: 'Cash on delivery',
  BANK_TRANSFER: 'Bank transfer',
  PAYHERE: 'Card (PayHere)',
};

export function formatLKR(amount: number): string {
  return `LKR ${amount.toLocaleString('en-LK', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}
