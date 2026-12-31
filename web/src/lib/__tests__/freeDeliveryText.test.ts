import { describe, expect, it } from 'vitest';
import { freeDeliveryText } from '../api';

const at = (freeShippingThreshold: number) => ({ defaultShippingCost: 350, freeShippingThreshold });

describe('freeDeliveryText', () => {
  it('shows the threshold from Settings in each wording', () => {
    expect(freeDeliveryText(at(5000))).toBe('Free delivery on orders over Rs. 5,000');
    expect(freeDeliveryText(at(7500), 'medium')).toBe('Free delivery over Rs. 7,500');
    expect(freeDeliveryText(at(12000), 'short')).toBe('Free over Rs. 12,000');
  });

  it('says every order is free when the threshold is zero', () => {
    expect(freeDeliveryText(at(0))).toBe('Free delivery on every order');
    expect(freeDeliveryText(at(0), 'short')).toBe('Free on every order');
  });
});
