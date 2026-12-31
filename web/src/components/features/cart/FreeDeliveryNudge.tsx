'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { canQuickAdd, deliveryProgress, pickSuggestions } from '@/lib/freeDelivery';
import { trackShoppingEvent } from '@/lib/metaPixel';
import { storefrontApi } from '@/lib/storefrontApi';
import { useCartStore } from '@/stores/cartStore';
import type { Product } from '@/types/catalog';

function formatRs(v: number): string {
  return `Rs. ${v.toLocaleString('en-LK', { maximumFractionDigits: 2 })}`;
}

// Loaded once per visit and shared by the cart and checkout pages.
let productsRequest: Promise<Product[]> | null = null;
function loadProducts(): Promise<Product[]> {
  productsRequest ??= storefrontApi.listProducts().catch(() => {
    productsRequest = null; // try again next time
    return [];
  });
  return productsRequest;
}

interface Props {
  /** Subtotal after discounts: what free delivery is measured on. */
  subtotalAfterDiscount: number;
  /** Free-delivery threshold from Settings; null until the price preview returns. */
  threshold: number | null;
  /** Delivery charge from the price preview; null until it returns. */
  shippingAmount: number | null;
  /** Show up to three products that would reach free delivery. */
  suggestions?: boolean;
}

/**
 * Progress towards free delivery, with a way to reach it: a link back to the
 * shop and, optionally, products to add without leaving the page.
 */
export function FreeDeliveryNudge({ subtotalAfterDiscount, threshold, shippingAmount, suggestions = false }: Props) {
  const items = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const [products, setProducts] = useState<Product[]>([]);

  const progress = threshold === null || threshold <= 0 ? null : deliveryProgress(subtotalAfterDiscount, threshold);
  // The preview decides; the bar only explains it.
  const free = shippingAmount === 0;
  const showSuggestions = suggestions && progress !== null && !free;

  useEffect(() => {
    if (!showSuggestions) return;
    let ignore = false;
    loadProducts().then((list) => {
      if (!ignore) setProducts(list);
    });
    return () => {
      ignore = true;
    };
  }, [showSuggestions]);

  const picks = useMemo(
    () => (showSuggestions && progress ? pickSuggestions(products, items.map((i) => i.productId), progress.gap) : []),
    [showSuggestions, progress?.gap, products, items] // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (progress === null || shippingAmount === null) return null;

  if (free) {
    return (
      <div className="rounded-[12px] bg-brand-olive/10 px-3 py-2.5 text-[0.84rem] font-semibold text-brand-olive">
        🎉 You get free delivery
      </div>
    );
  }

  function quickAdd(product: Product) {
    addItem(
      {
        productId: product.id,
        name: product.name,
        price: product.price,
        imageUrl: product.images[0]?.url ?? null,
        shippingCost: product.shippingCost ?? null,
      },
      1
    );
    trackShoppingEvent('AddToCart', product.price, [{ id: product.id, quantity: 1, item_price: product.price }], {
      content_name: product.name,
      content_category: product.category.name,
    });
    toast.success(`${product.name} added to cart`);
  }

  return (
    <div className="rounded-[12px] border border-brand-line bg-brand-cream/40 p-3">
      <p className="text-[0.84rem] font-semibold text-brand-ink">
        🚚 Add <span className="text-brand-indigo">{formatRs(progress.gap)}</span> more for free delivery
      </p>
      <div
        role="progressbar"
        aria-label="Progress to free delivery"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        className="mt-2 h-2 overflow-hidden rounded-full bg-brand-line"
      >
        <div className="h-full rounded-full bg-brand-indigo transition-all" style={{ width: `${progress.percent}%` }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[0.74rem] text-brand-ink-soft">
        <span>
          {formatRs(subtotalAfterDiscount)} of {formatRs(threshold!)}
        </span>
        <Link href="/products?sort=price-asc" className="font-semibold text-brand-indigo hover:underline">
          Browse more →
        </Link>
      </div>

      {picks.length > 0 && (
        <div className="mt-3 border-t border-brand-line pt-3">
          <p className="mb-2 text-[0.76rem] font-semibold uppercase tracking-[0.05em] text-brand-ink-soft">
            Add one of these
          </p>
          <ul className="space-y-2">
            {picks.map((p) => {
              const quick = canQuickAdd(p);
              const closes = p.price >= progress.gap;
              return (
                <li key={p.id} className="flex items-center gap-2.5 rounded-[10px] bg-white p-2">
                  <Link
                    href={`/products/${p.slug}`}
                    className="h-11 w-11 shrink-0 overflow-hidden rounded-[8px] bg-brand-cream/60"
                  >
                    {p.images[0]?.url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.images[0].url} alt="" className="h-full w-full object-cover" />
                    )}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/products/${p.slug}`}
                      className="block truncate text-[0.82rem] font-semibold text-brand-ink hover:text-brand-indigo"
                    >
                      {p.name}
                    </Link>
                    <span className="text-[0.74rem] text-brand-ink-soft">
                      {quick ? formatRs(p.price) : `From ${formatRs(p.price)}`}
                      {closes && <span className="ml-1 whitespace-nowrap font-semibold text-brand-olive">· free delivery</span>}
                    </span>
                  </div>
                  {quick ? (
                    <button
                      type="button"
                      onClick={() => quickAdd(p)}
                      aria-label={`Add ${p.name} to cart`}
                      className="shrink-0 rounded-full bg-brand-indigo px-3 py-1.5 text-[0.76rem] font-bold text-white hover:bg-brand-indigo-soft"
                    >
                      + Add
                    </button>
                  ) : (
                    <Link
                      href={`/products/${p.slug}`}
                      className="shrink-0 rounded-full border border-brand-indigo px-3 py-1.5 text-[0.76rem] font-bold text-brand-indigo hover:bg-brand-indigo/5"
                    >
                      Choose →
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
