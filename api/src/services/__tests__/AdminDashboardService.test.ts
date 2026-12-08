jest.mock('../../lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('../../lib/prisma', () => ({ prisma: {} }));
jest.mock('../AdminOrderService', () => ({ AdminOrderService: jest.fn() }));

import { dashboardPeriods, periodRanges } from '../AdminDashboardService';

const iso = (d: Date) => d.toISOString();

describe('dashboardPeriods (Sri Lanka time, UTC+5:30)', () => {
  // 8 Dec 2026, 10:00 in Colombo
  const now = new Date('2026-12-08T04:30:00.000Z');
  const p = dashboardPeriods(now);

  it('starts "today" at midnight Colombo time', () => {
    expect(iso(p.today[0].from)).toBe('2026-12-07T18:30:00.000Z');
    expect(iso(p.today[0].to)).toBe(iso(now));
  });

  it('compares today with yesterday up to the same time of day', () => {
    expect(iso(p.today[1].from)).toBe('2026-12-06T18:30:00.000Z');
    expect(iso(p.today[1].to)).toBe('2026-12-07T04:30:00.000Z');
  });

  it('counts the last 7 days including today, against the 7 before', () => {
    expect(iso(p.last7Days[0].from)).toBe('2026-12-01T18:30:00.000Z'); // 2 Dec Colombo
    expect(iso(p.last7Days[1].from)).toBe('2026-11-24T18:30:00.000Z'); // 25 Nov Colombo
  });

  it('starts "this month" on the 1st, Colombo time, and compares month-to-date', () => {
    expect(iso(p.thisMonth[0].from)).toBe('2026-11-30T18:30:00.000Z'); // 1 Dec Colombo
    expect(iso(p.thisMonth[1].from)).toBe('2026-10-31T18:30:00.000Z'); // 1 Nov Colombo
    expect(iso(p.thisMonth[1].to)).toBe('2026-11-08T04:30:00.000Z'); // 8 Nov, 10:00 Colombo
  });

  it('uses Colombo date just after local midnight, when UTC is still the previous day', () => {
    const justAfterMidnight = new Date('2026-12-07T18:45:00.000Z'); // 8 Dec 00:15 Colombo
    expect(iso(dashboardPeriods(justAfterMidnight).today[0].from)).toBe('2026-12-07T18:30:00.000Z');
  });

  it('handles January by comparing with December of the previous year', () => {
    const jan = dashboardPeriods(new Date('2027-01-05T06:00:00.000Z'));
    expect(iso(jan.thisMonth[0].from)).toBe('2026-12-31T18:30:00.000Z');
    expect(iso(jan.thisMonth[1].from)).toBe('2026-11-30T18:30:00.000Z');
  });
});

describe('periodRanges', () => {
  it('never lets the previous period run past the start of the current one', () => {
    // 31 days into a month compared against a 30-day month
    const start = new Date('2026-12-01T00:00:00.000Z');
    const prevStart = new Date('2026-11-01T00:00:00.000Z');
    const now = new Date('2026-12-31T23:00:00.000Z');
    const [, previous] = periodRanges(start, prevStart, now);
    expect(iso(previous.to)).toBe(iso(start));
  });
});
