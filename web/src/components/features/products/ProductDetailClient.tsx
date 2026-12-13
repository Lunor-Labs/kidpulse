'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { GiftCardDialog } from '@/components/features/gift-cards/GiftCardDialog';
import { GiftCardSamples } from '@/components/features/gift-cards/GiftCardSamples';
import { GiftWhatsAppLink } from '@/components/features/gift-cards/GiftWhatsAppLink';
import { GiftCount } from '@/components/features/gift-cards/GiftCount';
import { useGiftCardDraft } from '@/hooks/useGiftCardDraft';
import { GIFT_CARD_MIN_GIFTS } from '@/lib/giftCard';
import { useCartStore } from '@/stores/cartStore';
import { VariantSelector } from './VariantSelector';
import { QuantitySelector } from './QuantitySelector';
import { WishlistButton } from './WishlistButton';
import {
  MultiStageSelector,
  type MultiStageSelectorValue,
  type VariantStage,
  type VariantStageOption,
} from './MultiStageSelector';
import type { Product, Variant } from '@/types/catalog';

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

function discountPercent(price: number, compareAt: number) {
  return Math.round(((compareAt - price) / compareAt) * 100);
}

function formatPrice(p: number) {
  return `Rs. ${p.toLocaleString('en-LK')}`;
}

function extractFirstImage(html: string): string | null {
  const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return match ? match[1] : null;
}

function removeFirstImage(html: string): string {
  return html.replace(/<img[^>]+>/i, '');
}

interface ProductDetailClientProps {
  product: Product;
}

export function ProductDetailClient({ product }: ProductDetailClientProps) {
  const addItem = useCartStore((s) => s.addItem);

  const variants = product.variants ?? [];
  const hasVariants = variants.length > 0;
  const hasMultiStage =
    product.hasMultiStageVariants === true && (product.variantStages?.length ?? 0) > 0;

  const [selectedVariant, setSelectedVariant] = useState<Variant | null>(
    variants.find((v) => v.stockQuantity > 0) ?? variants[0] ?? null
  );
  const [pendingPacks, setPendingPacks] = useState<MultiStageSelectorValue[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [selectedStage1Option, setSelectedStage1Option] = useState<VariantStageOption | null>(null);

  const isPersonalizable = product.isPersonalizable === true && !hasMultiStage;
  const giftCardState = useGiftCardDraft();
  const [cardOpen, setCardOpen] = useState(false);
  // Thank-you cards come with bigger orders only.
  const withCard = isPersonalizable && quantity >= GIFT_CARD_MIN_GIFTS;

  let activePrice = product.price;
  let activeCompareAt = product.compareAtPrice;
  let activeStock = product.stockQuantity;

  if (hasMultiStage && selectedStage1Option) {
    if (selectedStage1Option.priceOverride != null) {
      activePrice = selectedStage1Option.priceOverride;
    }
  } else if (!hasMultiStage && hasVariants && selectedVariant) {
    activePrice = selectedVariant.price;
    activeCompareAt = selectedVariant.compareAtPrice;
    activeStock = selectedVariant.stockQuantity;
  }

  const isOutOfStock = activeStock === 0;
  const pct = activeCompareAt ? discountPercent(activePrice, activeCompareAt) : null;
  const rating = product.avgRating ?? 0;
  const reviewCount = product.reviewCount ?? 0;
  const multiStageReady = !hasMultiStage || pendingPacks.length > 0;
  const canAddToCart = !isOutOfStock && multiStageReady;

  const firstImageSrc = extractFirstImage(product.description);
  const descriptionWithoutFirstImage = firstImageSrc
    ? removeFirstImage(product.description)
    : product.description;

  // Meta Pixel: ViewContent
  useEffect(() => {
    window.fbq?.('track', 'ViewContent', {
      content_ids: [product.id],
      content_name: product.name,
      content_category: product.category.name,
      content_type: 'product',
      value: product.price,
      currency: 'LKR',
    });
  }, [product.id, product.name, product.category.name, product.price]);

  const handleAddToCart = () => {
    const giftCard = withCard ? giftCardState.submit() : null;
    if (withCard && !giftCard) return; // the pop-up shows what is missing
    setCardOpen(false);
    if (hasMultiStage && pendingPacks.length > 0) {
      for (const pack of pendingPacks) {
        addItem(
          {
            productId: product.id,
            variantId: null,
            variantLabel: pack.displayLabel,
            stage1OptionId: pack.stage1OptionId,
            stageSelections: pack.stageSelections,
            name: product.name,
            price: pack.priceOverride ?? product.price,
            imageUrl: product.images[0]?.url ?? null,
            shippingCost: product.shippingCost ?? null,
          },
          1
        );
      }

      // Meta Pixel: AddToCart (multi-stage)
      window.fbq?.('track', 'AddToCart', {
        content_ids: [product.id],
        content_name: product.name,
        content_category: product.category.name,
        content_type: 'product',
        num_items: pendingPacks.length,
        value: pendingPacks.reduce((sum, p) => sum + (p.priceOverride ?? product.price), 0),
        currency: 'LKR',
      });

      setPendingPacks([]);
      setSelectedStage1Option(null);
      toast.success(`${pendingPacks.length} pack${pendingPacks.length > 1 ? 's' : ''} added to cart!`);
    } else {
      addItem(
        {
          productId: product.id,
          variantId: selectedVariant?.id ?? null,
          variantLabel: selectedVariant?.label ?? null,
          stage1OptionId: null,
          stageSelections: null,
          name: product.name,
          price: activePrice,
          imageUrl: selectedVariant?.imageUrl ?? product.images[0]?.url ?? null,
          shippingCost: product.shippingCost ?? null,
          giftCard,
        },
        quantity
      );

      // Meta Pixel: AddToCart
      window.fbq?.('track', 'AddToCart', {
        content_ids: [product.id],
        content_name: product.name,
        content_category: product.category.name,
        content_type: 'product',
        num_items: quantity,
        value: activePrice * quantity,
        currency: 'LKR',
      });

      toast.success(`${product.name} added to cart!`);
      if (giftCard) giftCardState.reset();
    }
    setQuantity(1);
  };

  return (
    <div className="min-w-0">
      <div className="mb-2 text-[0.75rem] font-bold uppercase tracking-[0.06em] text-brand-sky-deep">
        {product.category.name}
      </div>

      <h1 className="mb-3 font-chewy text-[1.9rem] leading-tight text-brand-indigo">
        {product.name}
      </h1>

      <div className="mb-4 flex items-center gap-2">
        <span className="text-[0.9rem] tracking-[1px] text-brand-gold-deep">
          {'★'.repeat(Math.round(rating) || 5)}
          <span className="text-brand-line">
            {'★'.repeat(Math.max(0, 5 - (Math.round(rating) || 5)))}
          </span>
        </span>
        <span className="text-[0.82rem] text-brand-ink-soft">
          {reviewCount > 0
            ? `${rating.toFixed(1)} · ${reviewCount} review${reviewCount !== 1 ? 's' : ''}`
            : 'No reviews yet'}
        </span>
      </div>

      <div className="mb-2 flex items-baseline gap-3">
        <span className="text-[1.6rem] font-bold text-brand-indigo">
          {formatPrice(activePrice)}
        </span>
        {activeCompareAt && (
          <span className="text-[0.95rem] text-brand-ink-soft line-through">
            {formatPrice(activeCompareAt)}
          </span>
        )}
        {pct && (
          <span className="rounded-full bg-brand-berry px-[10px] py-[3px] text-[0.74rem] font-bold text-white">
            Save {pct}%
          </span>
        )}
      </div>

      <div className="mb-5">
        {isOutOfStock ? (
          <span className="text-[0.84rem] font-bold text-brand-berry">✕ Out of stock</span>
        ) : (
          <span className="text-[0.84rem] font-bold text-brand-olive">
            ✔ In stock
            {activeStock <= (product.lowStockAlert ?? 5) && activeStock > 0 && (
              <span className="ml-2 text-brand-berry">· Only {activeStock} left!</span>
            )}
          </span>
        )}
      </div>

      {hasMultiStage && selectedStage1Option && (
        <div className="mb-4 flex items-center gap-3 rounded-[12px] border border-brand-indigo/20 bg-brand-indigo/5 px-4 py-3">
          <div className="flex-1 min-w-0">
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-brand-indigo/60">
              Selected Pack
            </p>
            <p className="text-[0.92rem] font-bold text-brand-indigo">
              {selectedStage1Option.label}
              {selectedStage1Option.priceOverride != null && (
                <span className="ml-2 text-[0.84rem] font-normal text-brand-ink-soft">
                  · {formatPrice(selectedStage1Option.priceOverride)}
                </span>
              )}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-brand-indigo/10 px-2.5 py-1 text-[0.72rem] font-semibold text-brand-indigo">
            {selectedStage1Option.selectCount ?? 1} character{(selectedStage1Option.selectCount ?? 1) > 1 ? 's' : ''}
          </span>
        </div>
      )}

      {hasMultiStage && product.variantStages ? (
        <div className="mb-5">
          <MultiStageSelector
            stages={product.variantStages as VariantStage[]}
            onAddPack={(pack) => setPendingPacks((prev) => [...prev, pack])}
            onRemovePack={(index) =>
              setPendingPacks((prev) => prev.filter((_, i) => i !== index))
            }
            onStage1Select={(option) => setSelectedStage1Option(option)}
          />
        </div>
      ) : hasVariants ? (
        <VariantSelector
          title={isPersonalizable ? 'Choose the gift' : undefined}
          variants={variants}
          selectedVariantId={selectedVariant?.id ?? null}
          onSelect={(v) => {
            setSelectedVariant(v);
            // Keep the number of gifts when a parent compares gifts.
            setQuantity((q) => (isPersonalizable ? Math.max(1, Math.min(q, v.stockQuantity)) : 1));
          }}
        />
      ) : null}

      {!isOutOfStock && isPersonalizable && (
        <>
          <GiftCount
            quantity={quantity}
            stock={activeStock}
            unitPrice={activePrice}
            productName={product.name}
            onChange={setQuantity}
          />
          <GiftCardSamples />
          <GiftCardDialog
            open={cardOpen}
            state={giftCardState}
            productName={product.name}
            orderSummary={`${quantity} gift${quantity === 1 ? '' : 's'} · ${formatPrice(quantity * activePrice)}`}
            onClose={() => setCardOpen(false)}
            onSubmit={handleAddToCart}
          />
        </>
      )}

      {!isOutOfStock && !hasMultiStage && !isPersonalizable && (
        <QuantitySelector
          quantity={quantity}
          maxQuantity={Math.min(activeStock, 10)}
          onChange={setQuantity}
        />
      )}

      <button
        onClick={withCard ? () => setCardOpen(true) : handleAddToCart}
        disabled={!canAddToCart}
        className="mb-3 w-full rounded-[14px] bg-brand-indigo py-4 text-[1rem] font-bold text-white transition-colors hover:bg-brand-indigo-soft disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isOutOfStock
          ? '✕ Out of Stock'
          : hasMultiStage && pendingPacks.length === 0
            ? 'Select your pack to continue'
            : hasMultiStage
              ? `🛒 Add ${pendingPacks.length} pack${pendingPacks.length > 1 ? 's' : ''} to Cart`
              : withCard
                ? 'Add card details & continue'
                : '🛒 Add to Cart'}
      </button>
      {isPersonalizable && (
        <GiftWhatsAppLink
          productName={product.name}
          variantLabel={selectedVariant?.label ?? null}
          quantity={quantity}
        />
      )}
      <WishlistButton
        productId={product.id}
        productName={product.name}
        productPrice={product.price}
        productCategory={product.category.name}
        variant="bar"
      />
    </div>
  );
}