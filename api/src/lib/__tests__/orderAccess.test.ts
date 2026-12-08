import { canAccessOrder, formatOrderNumber, generateOrderAccessKey } from '../orderAccess';

describe('formatOrderNumber', () => {
  it('prefixes the counter', () => {
    expect(formatOrderNumber(10001)).toBe('KP-10001');
  });
});

describe('generateOrderAccessKey', () => {
  it('returns a URL-safe random key', () => {
    const a = generateOrderAccessKey();
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(generateOrderAccessKey()).not.toBe(a);
  });
});

describe('canAccessOrder', () => {
  const order = { userId: 'owner', accessKey: 'secret-key' };

  it('lets the logged-in owner in without a key', () => {
    expect(canAccessOrder(order, 'owner', null)).toBe(true);
  });

  it('lets a guest in with the right key', () => {
    expect(canAccessOrder(order, null, 'secret-key')).toBe(true);
  });

  it('turns away a guest with no key or a wrong key', () => {
    expect(canAccessOrder(order, null, null)).toBe(false);
    expect(canAccessOrder(order, null, 'wrong-key!')).toBe(false);
    expect(canAccessOrder(order, null, 'x')).toBe(false);
  });

  it('turns away another logged-in user without the key', () => {
    expect(canAccessOrder(order, 'someone-else', null)).toBe(false);
  });

  describe('orders placed before keys existed', () => {
    const legacy = { userId: 'owner', accessKey: null };

    it('stay open to guests, as before', () => {
      expect(canAccessOrder(legacy, null, null)).toBe(true);
    });

    it('stay closed to other logged-in users, as before', () => {
      expect(canAccessOrder(legacy, 'someone-else', null)).toBe(false);
    });
  });
});
