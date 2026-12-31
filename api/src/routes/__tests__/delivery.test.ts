import express from 'express';
import request from 'supertest';

const findUnique = jest.fn();
jest.mock('../../lib/prisma', () => ({ prisma: { adminSettings: { findUnique } } }));

import { deliveryRouter } from '../delivery';

const app = express().use('/api/v1/delivery', deliveryRouter);

describe('GET /api/v1/delivery', () => {
  it('returns the delivery settings from admin Settings', async () => {
    findUnique.mockResolvedValue({ defaultShippingCost: '400.00', freeShippingThreshold: '7500.00' });
    const res = await request(app).get('/api/v1/delivery');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ defaultShippingCost: 400, freeShippingThreshold: 7500 });
  });

  it('falls back to checkout defaults before Settings are saved', async () => {
    findUnique.mockResolvedValue(null);
    const res = await request(app).get('/api/v1/delivery');
    expect(res.body.data).toEqual({ defaultShippingCost: 350, freeShippingThreshold: 5000 });
  });
});
