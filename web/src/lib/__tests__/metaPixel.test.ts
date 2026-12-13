import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
vi.mock('@/lib/apiClient', () => ({ apiClient: { post: (...a: unknown[]) => post(...a) } }));

import { useAuthStore } from '@/stores/authStore';
import {
  getMetaCookies,
  savePendingPurchase,
  takePendingPurchase,
  trackPurchaseOnce,
  trackShoppingEvent,
} from '../metaPixel';

const purchase = {
  orderNumber: 'KP-10001',
  value: 2500,
  contents: [{ id: 'p1', quantity: 2, item_price: 1250 }],
};

describe('metaPixel', () => {
  const fbq = vi.fn();
  beforeEach(() => {
    window.fbq = fbq;
    post.mockReset().mockResolvedValue(undefined);
    localStorage.clear();
    sessionStorage.clear();
    useAuthStore.getState().clear();
  });
  afterEach(() => {
    fbq.mockReset();
    document.cookie = '_fbp=; max-age=0';
  });

  it('reports a purchase once, with the order number as event id', () => {
    trackPurchaseOnce(purchase);
    trackPurchaseOnce(purchase);
    expect(fbq).toHaveBeenCalledTimes(1);
    expect(fbq).toHaveBeenCalledWith(
      'track',
      'Purchase',
      expect.objectContaining({ value: 2500, currency: 'LKR', content_ids: ['p1'], num_items: 2 }),
      { eventID: 'KP-10001' }
    );
  });

  it('sends add to cart to the pixel and the server with the same event id', () => {
    document.cookie = '_fbp=fb.1.123.456';
    trackShoppingEvent('AddToCart', 1000, [{ id: 'p1', quantity: 1, item_price: 1000 }]);
    const eventId = fbq.mock.calls[0][3].eventID;
    expect(eventId).toBeTruthy();
    expect(post).toHaveBeenCalledWith(
      '/api/v1/meta/events',
      expect.objectContaining({
        eventName: 'AddToCart',
        eventId,
        value: 1000,
        contents: [{ id: 'p1', quantity: 1 }],
        fbp: 'fb.1.123.456',
      }),
      null
    );
  });

  it('sends ViewContent with the product name to the pixel and the server', () => {
    trackShoppingEvent('ViewContent', 500, [{ id: 'p1', quantity: 1, item_price: 500 }], {
      content_name: 'Paint Kit',
    });
    expect(fbq).toHaveBeenCalledTimes(1);
    const [, name, params, opts] = fbq.mock.calls[0];
    expect(name).toBe('ViewContent');
    expect(params).toEqual(
      expect.objectContaining({ content_ids: ['p1'], content_name: 'Paint Kit', content_type: 'product', value: 500, currency: 'LKR' })
    );
    expect(post).toHaveBeenCalledWith(
      '/api/v1/meta/events',
      expect.objectContaining({ eventName: 'ViewContent', eventId: opts.eventID, contentName: 'Paint Kit' }),
      null
    );
  });

  it('skips staff', () => {
    useAuthStore.getState().setSession(
      { id: 's', email: 'a@b.lk', fullName: null, role: 'super_admin' },
      'token'
    );
    trackShoppingEvent('AddToCart', 1000, [{ id: 'p1', quantity: 1 }]);
    trackPurchaseOnce(purchase);
    expect(fbq).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it('keeps a card sale until the matching success page', () => {
    savePendingPurchase(purchase);
    expect(takePendingPurchase('KP-99999')).toBeNull();
    expect(takePendingPurchase('KP-10001')).toEqual(purchase);
    expect(takePendingPurchase('KP-10001')).toBeNull();
  });

  it('builds fbc from fbclid when the cookie is not set yet', () => {
    window.history.pushState({}, '', '/?fbclid=abc123');
    expect(getMetaCookies().fbc).toMatch(/^fb\.1\.\d+\.abc123$/);
    window.history.pushState({}, '', '/');
  });
});
