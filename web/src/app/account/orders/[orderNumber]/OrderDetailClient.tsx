'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GiftCardSummary } from '@/components/features/gift-cards/GiftCardSummary';
import { storefrontApi } from '@/lib/storefrontApi';
import { useCourierTracking } from '@/hooks/useCourierTracking';
import { canPayOnline } from '@/lib/payhere';
import { PayNowCard } from '@/components/features/orders/PayNowCard';
import { CourierTrackingStatus } from '@/components/features/orders/CourierTrackingStatus';
import { useAuthStore } from '@/stores/authStore';
import type { Order } from '@/types/catalog';

function formatLKR(v: number): string {
  return `LKR ${v.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-LK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: 'Pending payment',
  PROCESSING: 'Processing',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
};

const PAYMENT_LABELS: Record<string, string> = {
  COD: 'Cash on Delivery',
  BANK_TRANSFER: 'Bank transfer',
  PAYHERE: 'Card (PayHere)',
};

/** Parses "Product Name (Kit Size — Char ×1, Char ×2)" into its parts. */
function parseItemName(name: string): {
  baseName: string;
  kitSize: string | null;
  characters: string | null;
} {
  const parenMatch = name.match(/^(.+?)\s*\((.+)\)$/);
  if (!parenMatch) return { baseName: name, kitSize: null, characters: null };

  const baseName = parenMatch[1].trim();
  const inner = parenMatch[2].trim();
  const dashIdx = inner.indexOf(' — ');

  if (dashIdx === -1) {
    return { baseName, kitSize: inner, characters: null };
  }

  return {
    baseName,
    kitSize: inner.slice(0, dashIdx).trim(),
    characters: inner.slice(dashIdx + 3).trim(),
  };
}

export function OrderDetailClient({ orderNumber }: { orderNumber: string }) {
  const token = useAuthStore((s) => s.accessToken);
  const hydrated = useAuthStore((s) => s.hydrated);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated || !token) return;
    let ignore = false;
    storefrontApi
      .getOrder(orderNumber, token)
      .then((data) => {
        if (!ignore) setOrder(data);
      })
      .catch((err: Error) => {
        if (!ignore) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [orderNumber, token, hydrated]);

  const { tracking, loading: trackingLoading } = useCourierTracking(
    storefrontApi.getOrderTracking,
    orderNumber,
    order?.trackingNumber ?? null,
    token
  );

  if (error) {
    return (
      <p className="rounded-[10px] border border-brand-berry/30 bg-brand-berry/5 px-4 py-2 text-[0.85rem] text-brand-berry">
        {error}
      </p>
    );
  }
  if (!order) {
    return <p className="text-[0.9rem] text-brand-ink-soft">Loading order…</p>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-full bg-brand-cream px-3 py-1 text-[0.78rem] font-semibold text-brand-ink">
          {STATUS_LABELS[order.status] ?? order.status}
        </span>
        <span className="text-[0.82rem] text-brand-ink-soft">
          Placed {formatDate(order.createdAt)}
        </span>
        <span className="text-[0.82rem] text-brand-ink-soft">
          Payment: {PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod} —{' '}
          {order.paymentStatus}
        </span>
      </div>

      {canPayOnline(order) && (
        <PayNowCard
          orderNumber={order.orderNumber}
          total={formatLKR(order.total)}
          attemptsUsed={order.paymentAttempts ?? 0}
          token={token}
        />
      )}

      <div className="rounded-[14px] border border-brand-line bg-white p-4">
        <h3 className="mb-3 font-semibold text-brand-ink">Items</h3>
        <ul className="space-y-3">
          {order.items.map((item) => {
            const { baseName, kitSize, characters } = parseItemName(item.name);
            const isMultiStage = !!(kitSize || characters);

            return (
              <li key={item.id} className="flex items-center gap-3">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[8px] bg-brand-cream/40">
                  {item.imageUrl && (
                    <Image
                      src={item.imageUrl}
                      alt={baseName}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  {item.productSlug ? (
                    <Link
                      href={`/products/${item.productSlug}`}
                      className="truncate text-[0.9rem] font-semibold text-brand-ink hover:underline"
                    >
                      {baseName}
                    </Link>
                  ) : (
                    <span className="truncate text-[0.9rem] font-semibold text-brand-ink">
                      {baseName}
                    </span>
                  )}

                  {/* Kit size (e.g. "3 Character Kit") */}
                  {kitSize && (
                    <div className="text-[0.78rem] font-medium text-brand-indigo">
                      {kitSize}
                    </div>
                  )}

                  {/* Character selections (e.g. "Lion ×1, Elephant ×2") */}
                  {characters && (
                    <div className="text-[0.75rem] text-brand-ink-soft">
                      {characters}
                    </div>
                  )}

                  <div className={`text-[0.78rem] text-brand-ink-soft ${isMultiStage ? '' : 'mt-0.5'}`}>
                    {formatLKR(item.price)} × {item.quantity}
                  </div>
                  {item.giftCard && <GiftCardSummary card={item.giftCard} />}
                </div>
                <div className="text-[0.9rem] font-semibold">{formatLKR(item.lineTotal)}</div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-[14px] border border-brand-line bg-white p-4">
          <h3 className="mb-2 font-semibold text-brand-ink">Ship to</h3>
          <div className="text-[0.88rem] text-brand-ink-soft">
            {order.ship.fullName}
            <br />
            {order.ship.addressLine1}
            {order.ship.addressLine2 ? `, ${order.ship.addressLine2}` : ''}
            <br />
            {order.ship.city}, {order.ship.district}
            {order.ship.postalCode ? ` ${order.ship.postalCode}` : ''}
            <br />
            {order.ship.phone}
          </div>
        </div>
        <div className="rounded-[14px] border border-brand-line bg-white p-4">
          <h3 className="mb-2 font-semibold text-brand-ink">Totals</h3>
          <dl className="space-y-1 text-[0.9rem]">
            <div className="flex justify-between">
              <dt className="text-brand-ink-soft">Subtotal</dt>
              <dd>{formatLKR(order.subtotal)}</dd>
            </div>
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-brand-olive">
                <dt>Discount ({order.couponCode})</dt>
                <dd>−{formatLKR(order.discountAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-brand-ink-soft">Shipping</dt>
              <dd>{order.shippingAmount === 0 ? 'Free' : formatLKR(order.shippingAmount)}</dd>
            </div>
            <div className="flex justify-between border-t border-brand-line pt-2 font-bold">
              <dt>Total</dt>
              <dd>{formatLKR(order.total)}</dd>
            </div>
          </dl>
        </div>
      </div>
      
      {order.trackingNumber && (
        <div className="rounded-[14px] border border-brand-line bg-white p-4">
          <h3 className="mb-2 font-semibold text-brand-ink">Delivery tracking</h3>
          <CourierTrackingStatus
            trackingNumber={order.trackingNumber}
            phone={order.ship.phone}
            tracking={tracking}
            loading={trackingLoading}
          />
        </div>
      )}
      {order.notes && (
        <div className="rounded-[14px] border border-brand-line bg-white p-4">
          <h3 className="mb-1 font-semibold text-brand-ink">Order notes</h3>
          <p className="text-[0.88rem] text-brand-ink-soft">{order.notes}</p>
        </div>
      )}

      <div>
        <Link
          href="/account/orders"
          className="text-[0.85rem] font-semibold text-brand-indigo hover:underline"
        >
          ← Back to orders
        </Link>
      </div>
    </div>
  );
}