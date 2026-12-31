import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '@/types/catalog';

const addItem = vi.fn();
let cartItems: { productId: string }[] = [];
vi.mock('@/stores/cartStore', () => ({
  useCartStore: (pick: (s: unknown) => unknown) => pick({ items: cartItems, addItem }),
}));
vi.mock('@/lib/metaPixel', () => ({ trackShoppingEvent: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

const product = (id: string, price: number, extra: Partial<Product> = {}) =>
  ({
    id,
    name: id,
    slug: id,
    price,
    stockQuantity: 5,
    variants: [],
    images: [],
    shippingCost: null,
    category: { id: 'c', name: 'Kits', slug: 'kits' },
    ...extra,
  }) as unknown as Product;

const listProducts = vi.fn();
vi.mock('@/lib/storefrontApi', () => ({ storefrontApi: { listProducts: () => listProducts() } }));

import { FreeDeliveryNudge } from '../FreeDeliveryNudge';

describe('FreeDeliveryNudge', () => {
  beforeEach(() => {
    addItem.mockReset();
    cartItems = [{ productId: 'kit' }];
    listProducts.mockResolvedValue([
      product('Math Play Roll', 1200),
      product('Theater Kit', 1600, { variants: [{ id: 'v' }] } as Partial<Product>),
      product('kit', 800, { hasMultiStageVariants: true }),
    ]);
  });

  it('shows how much more is needed, a progress bar and a way back to the shop', () => {
    render(<FreeDeliveryNudge subtotalAfterDiscount={3800} threshold={5000} shippingAmount={350} />);
    expect(screen.getByText(/more for free delivery/)).toHaveTextContent('Add Rs. 1,200 more for free delivery');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '76');
    expect(screen.getByRole('link', { name: /browse more/i })).toHaveAttribute('href', '/products?sort=price-asc');
  });

  it('celebrates when delivery is free', () => {
    render(<FreeDeliveryNudge subtotalAfterDiscount={5800} threshold={5000} shippingAmount={0} suggestions />);
    expect(screen.getByText('🎉 You get free delivery')).toBeInTheDocument();
    expect(listProducts).not.toHaveBeenCalled();
  });

  it('suggests items: one tap for simple products, Choose for the rest, never what is in the cart', async () => {
    render(<FreeDeliveryNudge subtotalAfterDiscount={3800} threshold={5000} shippingAmount={350} suggestions />);
    const add = await screen.findByRole('button', { name: 'Add Math Play Roll to cart' });
    expect(screen.getByRole('link', { name: 'Choose →' })).toHaveAttribute('href', '/products/Theater Kit');
    expect(screen.queryByText('kit')).not.toBeInTheDocument();

    fireEvent.click(add);
    expect(addItem).toHaveBeenCalledWith(
      expect.objectContaining({ productId: 'Math Play Roll', price: 1200 }),
      1
    );
  });

  it('renders nothing until the price preview has returned', () => {
    const { container } = render(
      <FreeDeliveryNudge subtotalAfterDiscount={3800} threshold={null} shippingAmount={null} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
