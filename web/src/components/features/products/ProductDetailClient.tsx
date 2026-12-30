'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { GiftCardDialog } from '@/components/features/gift-cards/GiftCardDialog';
import { GiftCardSamples } from '@/components/features/gift-cards/GiftCardSamples';
import { GiftWhatsAppLink } from '@/components/features/gift-cards/GiftWhatsAppLink';
import { GiftCount } from '@/components/features/gift-cards/GiftCount';
import { useGiftCardDraft } from '@/hooks/useGiftCardDraft';
import { GIFT_CARD_MIN_GIFTS } from '@/lib/giftCard';
import { trackShoppingEvent } from '@/lib/metaPixel';
import { useCartStore } from '@/stores/cartStore';
import { VariantSelector } from './VariantSelector';
import { QuantitySelector } from './QuantitySelector';
import { WishlistButton } from './WishlistButton';
import { MultiStageSelector, type VariantStage } from './MultiStageSelector';
import {
  anyCharacterInStock,
  defaultPackId,
  describeCharacters,
  packSize,
  packStages,
  quantitiesForPack,
  toStageSelections,
  totalChosen,
  type CharacterQuantities,
} from '@/lib/packSelection';
import type { Product, Variant } from '@/types/catalog';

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
  const [quantity, setQuantity] = useState(1);

  // Multi-stage products open with the first pack chosen and its characters showing.
  const stages = (hasMultiStage ? product.variantStages : []) as VariantStage[];
  const { packs, characters } = packStages(stages);
  const [packId, setPackId] = useState<string | null>(() => defaultPackId(packs, characters));
  const [characterQuantities, setCharacterQuantities] = useState<CharacterQuantities>({});
  const selectedStage1Option = packs?.options.find((o) => o.id === packId) ?? null;
  const charactersNeeded = packSize(selectedStage1Option);
  const charactersLeft = charactersNeeded - totalChosen(characterQuantities);
  const packReady = selectedStage1Option !== null && charactersLeft === 0;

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

  const isOutOfStock = activeStock === 0 || (hasMultiStage && !anyCharacterInStock(characters));
  const pct = activeCompareAt ? discountPercent(activePrice, activeCompareAt) : null;
  const rating = product.avgRating ?? 0;
  const reviewCount = product.reviewCount ?? 0;
  const multiStageReady = !hasMultiStage || packReady;
  const canAddToCart = !isOutOfStock && multiStageReady;
  // Until the pack is full, the main button takes the shopper to the characters.
  const choosingCharacters = hasMultiStage && !isOutOfStock && selectedStage1Option !== null && !packReady;

  const firstImageSrc = extractFirstImage(product.description);
  const descriptionWithoutFirstImage = firstImageSrc
    ? removeFirstImage(product.description)
    : product.description;

  // Meta: ViewContent, from the browser and the server with the same event id
  useEffect(() => {
    trackShoppingEvent(
      'ViewContent',
      product.price,
      [{ id: product.id, quantity: 1, item_price: product.price }],
      { content_name: product.name, content_category: product.category.name }
    );
  }, [product.id, product.name, product.category.name, product.price]);

  const handleAddToCart = () => {
    const giftCard = withCard ? giftCardState.submit() : null;
    if (withCard && !giftCard) return; // the pop-up shows what is missing
    setCardOpen(false);
    if (hasMultiStage && packReady && selectedStage1Option && characters) {
      const stageSelections = toStageSelections(characterQuantities, characters);
      const price = selectedStage1Option.priceOverride ?? product.price;
      addItem(
        {
          productId: product.id,
          variantId: null,
          variantLabel: `${selectedStage1Option.label} — ${describeCharacters(stageSelections, characters)}`,
          stage1OptionId: selectedStage1Option.id,
          stageSelections,
          name: product.name,
          price,
          imageUrl: product.images[0]?.url ?? null,
          shippingCost: product.shippingCost ?? null,
        },
        1
      );

      // Meta Pixel: AddToCart (multi-stage)
      trackShoppingEvent(
        'AddToCart',
        price,
        [{ id: product.id, quantity: 1, item_price: price }],
        { content_name: product.name, content_category: product.category.name }
      );

      // Keep the pack chosen so another one is a few taps away.
      setCharacterQuantities({});
      toast.success(`${selectedStage1Option.label} added to cart!`, {
        description: 'Choose more characters to add another pack.',
      });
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
      trackShoppingEvent(
        'AddToCart',
        activePrice * quantity,
        [{ id: product.id, quantity, item_price: activePrice }],
        { content_name: product.name, content_category: product.category.name }
      );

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

      {hasMultiStage ? (
        <div className="mb-5">
          <MultiStageSelector
            stages={stages}
            packId={packId}
            quantities={characterQuantities}
            onPackChange={(id) => {
              const next = packs?.options.find((o) => o.id === id);
              setPackId(id);
              setCharacterQuantities((q) => quantitiesForPack(q, packSize(next)));
            }}
            onQuantitiesChange={setCharacterQuantities}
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

      {/* On phones the character grid is long, so a pack's button stays pinned to the bottom. */}
      <div
        className={
          hasMultiStage
            ? 'sticky bottom-0 z-30 -mx-4 mb-3 border-t border-brand-line bg-brand-paper/95 py-3 pl-4 pr-[84px] backdrop-blur lg:mx-0 lg:px-0'
            : 'mb-3'
        }
      >
        <button
          onClick={
            choosingCharacters
              ? () => document.getElementById('pack-characters')?.scrollIntoView({ behavior: 'smooth' })
              : withCard
                ? () => setCardOpen(true)
                : handleAddToCart
          }
          disabled={!canAddToCart && !choosingCharacters}
          className={`w-full rounded-[14px] py-4 text-[1rem] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            choosingCharacters
              ? 'border-2 border-brand-indigo bg-white text-brand-indigo hover:bg-brand-indigo/5'
              : 'bg-brand-indigo text-white hover:bg-brand-indigo-soft'
          }`}
        >
          {isOutOfStock
            ? '✕ Out of Stock'
            : hasMultiStage && !packReady
              ? charactersLeft === charactersNeeded
                ? `Choose ${charactersNeeded === 1 ? 'a character' : `${charactersNeeded} characters`} ↓`
                : `Pick ${charactersLeft} more character${charactersLeft > 1 ? 's' : ''} ↓`
              : hasMultiStage
                ? `🛒 Add to cart · ${formatPrice(activePrice)}`
                : withCard
                  ? 'Add card details & continue'
                  : '🛒 Add to Cart'}
        </button>
      </div>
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