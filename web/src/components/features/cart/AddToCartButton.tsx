'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { trackShoppingEvent } from '@/lib/metaPixel';
import { useCartStore } from '@/stores/cartStore';
import type { Product } from '@/types/catalog';

export function AddToCartButton({ product }: { product: Product }) {
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const hasVariants = (product.variants?.length ?? 0) > 0 || product.isPersonalizable === true;

  const handleAdd = () => {
    if (hasVariants) {
      router.push(`/products/${product.slug}`);
      return;
    }
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      imageUrl: product.images[0]?.url ?? null,
      shippingCost: product.shippingCost ?? null,
    });
    trackShoppingEvent(
      'AddToCart',
      product.price,
      [{ id: product.id, quantity: 1, item_price: product.price }],
      { content_name: product.name }
    );
    toast.success(`${product.name} added to cart`);
  };

  return (
    <Button className="w-full" onClick={handleAdd} disabled={product.stockQuantity === 0}>
      {product.stockQuantity === 0
        ? 'Out of Stock'
        : hasVariants
        ? 'Choose Options'
        : 'Add to Cart'}
    </Button>
  );
}
