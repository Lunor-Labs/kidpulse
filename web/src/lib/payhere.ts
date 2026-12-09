import type { Order, PayHereStartFields } from '@/types/catalog';

/** The API refuses to start a PayHere payment after this many attempts on one order. */
export const MAX_PAYHERE_ATTEMPTS = 3;

/** Whether the customer can still pay this order by card from the website. */
export function canPayOnline(order: Pick<Order, 'paymentMethod' | 'paymentStatus' | 'status' | 'paymentAttempts'>): boolean {
  return (
    order.paymentMethod === 'PAYHERE' &&
    order.paymentStatus !== 'PAID' &&
    (order.status === 'PENDING_PAYMENT' || order.status === 'FAILED') &&
    (order.paymentAttempts ?? 0) < MAX_PAYHERE_ATTEMPTS
  );
}

/** Sends the browser to PayHere's checkout with the fields the API signed. */
export function submitPayHereForm(fields: PayHereStartFields): void {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = fields.action;
  form.style.display = 'none';

  const entries = Object.entries(fields).filter(([key]) => key !== 'action') as Array<[string, string]>;
  for (const [key, value] of entries) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}
