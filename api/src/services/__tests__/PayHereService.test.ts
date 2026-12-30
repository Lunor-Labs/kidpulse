import crypto from 'node:crypto';

const order = {
  findUnique: jest.fn(),
  updateMany: jest.fn(),
};
const payment = { findFirst: jest.fn(), create: jest.fn() };
const orderStatusEvent = { create: jest.fn() };
const db = { order, payment, orderStatusEvent };

jest.mock('../../lib/prisma', () => ({
  prisma: { ...db, $transaction: (fn: (tx: typeof db) => unknown) => fn(db) },
}));
jest.mock('../../lib/logger', () => ({ logger: { warn: jest.fn(), info: jest.fn(), error: jest.fn() } }));
jest.mock('../../config/env', () => ({
  env: {
    PAYHERE_MERCHANT_ID: '1211111',
    PAYHERE_MERCHANT_SECRET: 'test-secret',
    PAYHERE_SANDBOX: true,
    WEB_BASE_URL: 'https://shop.test',
    API_PUBLIC_URL: 'https://api.test',
  },
}));
jest.mock('../MetaConversionsService', () => ({ metaConversions: { trackPurchase: jest.fn() } }));

import { logger } from '../../lib/logger';
import { metaConversions } from '../MetaConversionsService';
import { PayHereService } from '../PayHereService';

const md5 = (s: string) => crypto.createHash('md5').update(s).digest('hex').toUpperCase();

function notify(statusCode: string, over: Record<string, string> = {}) {
  const body = {
    merchant_id: '1211111',
    order_id: 'KP-10001',
    payhere_amount: '2500.00',
    payhere_currency: 'LKR',
    status_code: statusCode,
    payment_id: 'PH-1',
    ...over,
  };
  const md5sig = md5(
    `${body.merchant_id}${body.order_id}${body.payhere_amount}${body.payhere_currency}${body.status_code}${md5('test-secret')}`
  );
  return { ...body, md5sig };
}

const row = (over: Record<string, unknown> = {}) => ({
  id: 'o1',
  orderNumber: 'KP-10001',
  status: 'PENDING_PAYMENT',
  paymentStatus: 'UNPAID',
  paymentMethod: 'PAYHERE',
  paymentAttempts: 0,
  currency: 'LKR',
  total: 2500,
  subtotal: 2150,
  discountAmount: 0,
  shippingAmount: 350,
  shipEmail: 'parent@example.com',
  shipFullName: 'Nimali Perera',
  shipPhone: '0771234567',
  shipAddressLine1: '12 Lake Rd',
  shipAddressLine2: null,
  shipCity: 'Kandy',
  shipDistrict: 'Kandy',
  shipPostalCode: null,
  shipCountry: 'Sri Lanka',
  items: [{ name: 'Kit' }],
  ...over,
});

let email: { sendPaymentReceived: jest.Mock };
let service: PayHereService;

beforeEach(() => {
  jest.clearAllMocks();
  payment.findFirst.mockResolvedValue(null);
  order.updateMany.mockResolvedValue({ count: 1 });
  email = { sendPaymentReceived: jest.fn().mockResolvedValue(undefined) };
  service = new PayHereService(email as never);
});

/** What the conditional update asked for. */
const updateWhere = () => order.updateMany.mock.calls[0][0].where;

describe('PayHereService.handleNotify', () => {
  it('marks an unpaid order paid, once, and tells the customer', async () => {
    order.findUnique.mockResolvedValue(row());

    await service.handleNotify(notify('2'));

    expect(updateWhere()).toEqual({
      id: 'o1',
      paymentStatus: { not: 'PAID' },
      status: { in: ['PENDING_PAYMENT', 'FAILED'] },
    });
    expect(order.updateMany.mock.calls[0][0].data).toEqual({ paymentStatus: 'PAID', status: 'PROCESSING' });
    expect(orderStatusEvent.create).toHaveBeenCalledTimes(1);
    expect(email.sendPaymentReceived).toHaveBeenCalledTimes(1);
    expect(metaConversions.trackPurchase).toHaveBeenCalledWith('o1');
  });

  it('never lets a failure undo a payment', async () => {
    order.findUnique.mockResolvedValue(row({ status: 'PROCESSING', paymentStatus: 'PAID' }));
    order.updateMany.mockResolvedValue({ count: 0 }); // the database refuses: already paid

    await service.handleNotify(notify('-2', { payment_id: 'PH-2' }));

    expect(updateWhere()).toMatchObject({ paymentStatus: { not: 'PAID' } });
    expect(order.updateMany.mock.calls[0][0].data).toEqual({
      paymentAttempts: { increment: 1 },
      paymentStatus: 'FAILED',
    });
    expect(payment.create.mock.calls[0][0].data.status).toBe('FAILED'); // kept for the record
    expect(email.sendPaymentReceived).not.toHaveBeenCalled();
  });

  it('does not revive a cancelled order paid late, and flags it for a refund', async () => {
    order.findUnique
      .mockResolvedValueOnce(row({ status: 'CANCELLED' }))
      .mockResolvedValueOnce({ status: 'CANCELLED', paymentStatus: 'FAILED' });
    order.updateMany.mockResolvedValue({ count: 0 });

    await service.handleNotify(notify('2'));

    expect(email.sendPaymentReceived).not.toHaveBeenCalled();
    expect(metaConversions.trackPurchase).not.toHaveBeenCalled();
    const event = orderStatusEvent.create.mock.calls[0][0].data;
    expect(event).toMatchObject({ fromStatus: 'CANCELLED', toStatus: 'CANCELLED' });
    expect(event.note).toContain('Refund');
  });

  it('acts on a repeated notification only once', async () => {
    order.findUnique.mockResolvedValue(row());
    payment.findFirst.mockResolvedValue({ id: 'pay1' }); // already recorded

    await service.handleNotify(notify('2'));

    expect(payment.create).not.toHaveBeenCalled();
    expect(order.updateMany).not.toHaveBeenCalled();
    expect(email.sendPaymentReceived).not.toHaveBeenCalled();
  });

  it('records a chargeback for staff without changing the order', async () => {
    order.findUnique.mockResolvedValue(row({ status: 'PROCESSING', paymentStatus: 'PAID' }));

    await service.handleNotify(notify('-3'));

    expect(order.updateMany).not.toHaveBeenCalled();
    expect(payment.create.mock.calls[0][0].data.status).toBe('CHARGEBACK');
    expect(orderStatusEvent.create.mock.calls[0][0].data.note).toContain('chargeback');
  });

  it('only records a pending payment', async () => {
    order.findUnique.mockResolvedValue(row());

    await service.handleNotify(notify('0'));

    expect(payment.create.mock.calls[0][0].data.status).toBe('PENDING');
    expect(order.updateMany).not.toHaveBeenCalled();
  });

  it('still confirms the payment when the email fails', async () => {
    order.findUnique.mockResolvedValue(row());
    email.sendPaymentReceived.mockRejectedValue(new Error('SMTP down'));

    await expect(service.handleNotify(notify('2'))).resolves.toBeUndefined();
  });

  it('refuses a forged signature without logging a valid one', async () => {
    const forged = { ...notify('2'), md5sig: 'F'.repeat(32) };

    await expect(service.handleNotify(forged)).rejects.toThrow('Invalid PayHere signature');
    expect(order.findUnique).not.toHaveBeenCalled();
    expect(JSON.stringify((logger.warn as jest.Mock).mock.calls)).not.toContain(notify('2').md5sig);
  });
});

describe('PayHereService.buildStartFields', () => {
  it('refuses to start a payment on a cancelled order', async () => {
    order.findUnique.mockResolvedValue(row({ status: 'CANCELLED' }));
    await expect(service.buildStartFields('KP-10001')).rejects.toThrow('can no longer be paid');
  });

  it('starts a payment on an order waiting for one', async () => {
    order.findUnique.mockResolvedValue(row());
    await expect(service.buildStartFields('KP-10001')).resolves.toMatchObject({ amount: '2500.00' });
  });
});
