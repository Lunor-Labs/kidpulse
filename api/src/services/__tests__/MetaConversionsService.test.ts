import { createHash } from 'node:crypto';

const findFirst = jest.fn();
jest.mock('../../lib/prisma', () => ({ prisma: { staffUser: { findFirst } } }));
jest.mock('../../lib/logger', () => ({ logger: { warn: jest.fn() } }));
jest.mock('../../config/env', () => ({
  env: { META_IGNORE_EMAILS: 'Test@Example.com, other@x.lk', META_PIXEL_ID: '1' },
}));

import { MetaConversionsService, hashedUserData, normalisePhone } from '../MetaConversionsService';

const sha = (v: string) => createHash('sha256').update(v).digest('hex');

describe('normalisePhone', () => {
  it('swaps the leading 0 for 94', () => {
    expect(normalisePhone('077 123 4567')).toBe('94771234567');
  });
  it('keeps numbers that already have the country code', () => {
    expect(normalisePhone('+94 77-123-4567')).toBe('94771234567');
  });
  it('returns null for no digits', () => {
    expect(normalisePhone('--')).toBeNull();
  });
});

describe('hashedUserData', () => {
  it('normalises then hashes each detail', () => {
    const data = hashedUserData({
      email: ' Mum@Mail.com ',
      phone: '0771234567',
      fullName: 'Nimali  de Silva',
      city: 'Nuwara Eliya',
      externalId: 'user-1',
    });
    expect(data).toEqual({
      country: [sha('lk')],
      em: [sha('mum@mail.com')],
      ph: [sha('94771234567')],
      fn: [sha('nimali')],
      ln: [sha('silva')],
      ct: [sha('nuwaraeliya')],
      external_id: [sha('user-1')],
    });
  });
  it('leaves out missing details', () => {
    expect(Object.keys(hashedUserData({ fullName: 'Nimali' }))).toEqual(['country', 'fn']);
  });
});

describe('isTestEmail', () => {
  const service = new MetaConversionsService();
  beforeEach(() => findFirst.mockReset().mockResolvedValue(null));

  it('matches the ignore list without caring about case', async () => {
    await expect(service.isTestEmail('test@example.COM')).resolves.toBe(true);
    expect(findFirst).not.toHaveBeenCalled();
  });
  it('treats staff emails as tests', async () => {
    findFirst.mockResolvedValue({ id: 's1' });
    await expect(service.isTestEmail('admin@kidpulse.lk')).resolves.toBe(true);
  });
  it('lets customers through', async () => {
    await expect(service.isTestEmail('mum@mail.com')).resolves.toBe(false);
    await expect(service.isTestEmail(null)).resolves.toBe(false);
  });
  it('is off without an access token', () => {
    expect(service.isEnabled()).toBe(false);
  });
});
