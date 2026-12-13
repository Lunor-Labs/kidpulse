import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductDetailClient } from '@/components/features/products/ProductDetailClient';
import { colomboToday } from '@/lib/giftCard';
import { useCartStore } from '@/stores/cartStore';
import type { Product } from '@/types/catalog';

vi.mock('@/components/features/products/WishlistButton', () => ({
  WishlistButton: () => null,
}));

const product: Product = {
  id: 'p1',
  name: 'Return Gifts',
  slug: 'return-gifts',
  description: '',
  price: 500,
  compareAtPrice: null,
  sku: 'RG',
  stockQuantity: 60,
  ageRangeMin: null,
  ageRangeMax: null,
  isFeatured: false,
  isBestSeller: false,
  isPersonalizable: true,
  category: { id: 'c', name: 'Kits', slug: 'kits' },
  images: [],
  variants: [],
};

function daysFromToday(days: number): string {
  const date = new Date(`${colomboToday()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const add = () => fireEvent.click(screen.getByRole('button', { name: /add to cart/i }));
const openDialog = () => {
  // Cards come with 10 or more gifts.
  if (Number((screen.getByLabelText(/number of gifts/i) as HTMLInputElement).value) < 10) {
    type(/number of gifts/i, '10');
  }
  fireEvent.click(screen.getByRole('button', { name: /add card details/i }));
};
const tick = () => fireEvent.click(screen.getByRole('checkbox'));

describe('return gift designer', () => {
  beforeEach(() => {
    useCartStore.setState({ items: [] });
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    render(<ProductDetailClient product={product} />);
  });

  afterEach(cleanup);

  it('shows the sample cards, and the total', () => {
    type(/number of gifts/i, '20');
    expect(screen.getAllByRole('img', { name: /sample thank-you card/i })).toHaveLength(6);
    expect(screen.getByText('LKR 10,000')).toBeInTheDocument();
  });

  it('adds the gifts with their card', () => {
    type(/number of gifts/i, '20');
    type(/^child's name/i, 'Senuri');
    type(/whatsapp number/i, '0771234567');
    openDialog();
    type(/message on the card/i, 'See you soon!');
    type(/party date/i, daysFromToday(10));
    tick();
    add();
    const [item] = useCartStore.getState().items;
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(item.quantity).toBe(20);
    expect(item.giftCard).toMatchObject({
      childName: 'Senuri',
      whatsapp: '0771234567',
      age: null,
      message: 'See you soon!',
    });
  });

  it('fills the message when a ready-made one is tapped, and still lets you edit it', () => {
    openDialog();
    fireEvent.click(screen.getByRole('button', { name: 'You made my birthday magical!' }));
    const box = screen.getByLabelText(/message on the card/i) as HTMLTextAreaElement;
    expect(box.value).toBe('You made my birthday magical!');
    expect(screen.getByRole('button', { name: 'You made my birthday magical!' })).toHaveAttribute('aria-pressed', 'true');
    type(/message on the card/i, 'You made my day!');
    expect(box.value).toBe('You made my day!');
  });

  it('will not add until the spelling is checked, and asks again after an edit', () => {
    openDialog();
    type(/^child's name/i, 'Senuri');
    type(/whatsapp number/i, '0771234567');
    type(/party date/i, daysFromToday(10));
    tick();
    type(/^child's name/i, 'Senurri');
    add();
    expect(useCartStore.getState().items).toHaveLength(0);
    expect(screen.getByText(/tick this box/i)).toBeInTheDocument();
  });

  it('adds fewer than 10 gifts without a card', () => {
    expect(screen.getByRole('heading', { name: /10\+ gifts/ })).toBeInTheDocument();
    type(/number of gifts/i, '5');
    add();
    const [item] = useCartStore.getState().items;
    expect(item.quantity).toBe(5);
    expect(item.giftCard).toBeNull();
  });

  it('offers WhatsApp instead when the party is too soon', () => {
    openDialog();
    type(/^child's name/i, 'Senuri');
    type(/whatsapp number/i, '0771234567');
    type(/party date/i, daysFromToday(4));
    tick();
    add();
    expect(useCartStore.getState().items).toHaveLength(0);
    expect(screen.getByRole('link', { name: /ask on whatsapp/i })).toHaveAttribute(
      'href',
      expect.stringContaining('wa.me/94722559612'),
    );
  });
});
