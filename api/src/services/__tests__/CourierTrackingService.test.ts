import { CourierTrackingService, koombiyoTrackingUrl } from '../CourierTrackingService';

jest.mock('../../lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const delivered = {
  status: 200,
  message: 'Success',
  tracking: {
    name: 'R. Sahana',
    collected_date: '2026-11-02 23:58:59',
    destination_branch: 'Jaffna - Fulfilment',
    age: '1.71',
    order_status: 'Delivered',
    weight: '1.00',
  },
};

describe('koombiyoTrackingUrl', () => {
  it('builds the public tracking page link', () => {
    expect(koombiyoTrackingUrl('62487730', '0773292001')).toBe(
      'https://koombiyodelivery.lk/Track/track_id?id=62487730&phone=0773292001'
    );
  });

  it('encodes a +94 phone number', () => {
    expect(koombiyoTrackingUrl('62487730', '+94773292001')).toContain('phone=%2B94773292001');
  });
});

describe('CourierTrackingService.track', () => {
  it('maps a found parcel to a live status and omits the recipient name', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse(200, delivered));
    const service = new CourierTrackingService(fetchFn);

    const result = await service.track(' 62487730 ', '0773292001');

    expect(result.liveState).toBe('OK');
    expect(result.trackingNumber).toBe('62487730');
    expect(result.live).toEqual({
      status: 'Delivered',
      collectedAt: '2026-11-02T18:28:59.000Z',
      destinationBranch: 'Jaffna - Fulfilment',
      weightKg: 1,
    });
    expect(JSON.stringify(result)).not.toContain('Sahana');

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://koombiyodelivery.lk/api/track_order');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('waybill_id=62487730&phone=0773292001');
  });

  it('reports NOT_FOUND when Koombiyo has no matching parcel', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      jsonResponse(404, { status: 404, message: 'No tracking details found' })
    );
    const result = await new CourierTrackingService(fetchFn).track('1', '0700000000');
    expect(result.liveState).toBe('NOT_FOUND');
    expect(result.live).toBeNull();
    expect(result.trackingUrl).toContain('id=1');
  });

  it('reports UNAVAILABLE instead of throwing when Koombiyo is down', async () => {
    const fetchFn = jest.fn().mockRejectedValue(new Error('network down'));
    const result = await new CourierTrackingService(fetchFn).track('1', '0700000000');
    expect(result.liveState).toBe('UNAVAILABLE');
    expect(result.trackingUrl).toContain('koombiyodelivery.lk');
  });

  it('reports UNAVAILABLE on an unexpected response shape', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse(200, { status: 500 }));
    const result = await new CourierTrackingService(fetchFn).track('1', '0700000000');
    expect(result.liveState).toBe('UNAVAILABLE');
  });

  it('serves repeat lookups from the cache', async () => {
    const fetchFn = jest.fn().mockImplementation(async () => jsonResponse(200, delivered));
    const service = new CourierTrackingService(fetchFn);

    await service.track('62487730', '0773292001');
    await service.track('62487730', '0773292001');

    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
