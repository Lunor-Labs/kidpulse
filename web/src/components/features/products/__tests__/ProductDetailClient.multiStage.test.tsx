import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '@/types/catalog';

const addItem = vi.fn();
vi.mock('@/stores/cartStore', () => ({
  useCartStore: (pick: (s: { addItem: typeof addItem }) => unknown) => pick({ addItem }),
}));
vi.mock('@/lib/metaPixel', () => ({ trackShoppingEvent: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
vi.mock('../WishlistButton', () => ({ WishlistButton: () => null }));

import { ProductDetailClient } from '../ProductDetailClient';

const character = (id: string, label: string, sortOrder: number) => ({
  id,
  label,
  stockQuantity: 5,
  sortOrder,
  imageUrl: null,
});

const product: Product = {
  id: 'kit',
  name: 'DIY 3D Character Painting Kit',
  slug: 'kit',
  description: '<p>Paint your own</p>',
  price: 800,
  compareAtPrice: null,
  sku: 'KP-KIT',
  stockQuantity: 50,
  ageRangeMin: 3,
  ageRangeMax: 10,
  isFeatured: false,
  isBestSeller: false,
  category: { id: 'c1', name: 'Painting Kits', slug: 'painting-kits' },
  images: [],
  hasMultiStageVariants: true,
  variantStages: [
    {
      id: 's1',
      stageOrder: 0,
      label: 'Choose your pack',
      maxSelect: 1,
      options: [
        { id: 'p3', label: '3 Character Kit', selectCount: 3, priceOverride: 2100, stockQuantity: 0, sortOrder: 2 },
        { id: 'p1', label: '1 Character Kit', selectCount: 1, priceOverride: 800, stockQuantity: 0, sortOrder: 1 },
      ],
    },
    {
      id: 's2',
      stageOrder: 1,
      label: 'Characters',
      maxSelect: 3,
      options: [character('lion', 'Lion', 1), character('owl', 'Owl', 2)],
    },
  ],
} as unknown as Product;

const mainButton = () => screen.getByRole('button', { name: /add to cart/i });

beforeEach(() => addItem.mockClear());

describe('ProductDetailClient, multi-stage packs', () => {
  it('opens ready to buy: first pack and first character chosen', () => {
    render(<ProductDetailClient product={product} />);
    expect(screen.getByRole('radio', { name: /1 Character Kit/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: 'Choose Lion' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('✔ Chosen')).toBeInTheDocument();
    expect(mainButton()).toHaveTextContent('Add to cart · Rs. 800');
    expect(mainButton()).toBeEnabled();
  });

  it('swaps the character with a tap and adds the pack with one button', () => {
    render(<ProductDetailClient product={product} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose Owl' }));
    fireEvent.click(mainButton());

    expect(addItem).toHaveBeenCalledWith(
      expect.objectContaining({
        stage1OptionId: 'p1',
        stageSelections: [{ optionId: 'owl', quantity: 1 }],
        variantLabel: '1 Character Kit — Owl',
        price: 800,
      }),
      1
    );
    // Cleared after adding, so the same pack is not added again by accident.
    expect(mainButton()).toBeDisabled();
    expect(screen.getByText('Choose 1 more character to add this pack')).toBeInTheDocument();
  });

  it('shows progress above the characters and waits until a bigger pack is full', () => {
    render(<ProductDetailClient product={product} />);
    fireEvent.click(screen.getByRole('radio', { name: /3 Character Kit/ }));

    expect(screen.getByText('1 of 3 chosen')).toBeInTheDocument(); // Lion kept
    expect(screen.getByText('Choose 2 more characters to add this pack')).toBeInTheDocument();
    expect(mainButton()).toHaveTextContent('Add to cart · Rs. 2,100');
    expect(mainButton()).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Add one Owl' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add one Owl' }));
    expect(screen.getByText('✔ All 3 chosen')).toBeInTheDocument();
    expect(mainButton()).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Add one Lion' })).toBeDisabled(); // pack is full
  });
});
