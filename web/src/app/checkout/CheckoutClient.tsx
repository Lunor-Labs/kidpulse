"use client";

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { FreeDeliveryNudge } from '@/components/features/cart/FreeDeliveryNudge';
import { apiClient } from '@/lib/apiClient';
import { previewLines } from '@/lib/freeDelivery';
import { submitPayHereForm } from '@/lib/payhere';
import { eventLine } from '@/lib/giftCardDesigns';
import { storefrontApi } from '@/lib/storefrontApi';
import { useAuthStore } from '@/stores/authStore';
import { useCartStore } from '@/stores/cartStore';
import type { Address } from '@/types/account';
import type {
  CheckoutInput,
  CheckoutResult,
  CouponValidation,
  PaymentMethod,
} from '@/types/catalog';
import {
  getMetaCookies,
  savePendingPurchase,
  trackPurchaseOnce,
  trackShoppingEvent,
  type MetaPurchase,
} from '@/lib/metaPixel';

/** Cart lines as Meta contents, one per product. */
function cartContents(lines: Array<{ productId: string; price: number; quantity: number }>) {
  const byProduct = new Map<string, { id: string; quantity: number; item_price: number }>();
  for (const line of lines) {
    const entry = byProduct.get(line.productId);
    if (entry) {
      const total = entry.item_price * entry.quantity + line.price * line.quantity;
      entry.quantity += line.quantity;
      entry.item_price = Math.round((total / entry.quantity) * 100) / 100;
    } else {
      byProduct.set(line.productId, { id: line.productId, quantity: line.quantity, item_price: line.price });
    }
  }
  return [...byProduct.values()];
}

/** The sale as reported to Meta: products after discounts, without delivery. */
function purchaseFromOrder(order: CheckoutResult['order']): MetaPurchase {
  return {
    orderNumber: order.orderNumber,
    value: Math.max(0, order.subtotal - order.discountAmount),
    contents: cartContents(order.items),
  };
}

interface ShippingForm {
  fullName: string;
  phone: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  district: string;
  postalCode: string;
}

const EMPTY_SHIPPING: ShippingForm = {
  fullName: '',
  phone: '',
  email: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  district: '',
  postalCode: '',
};

function useHasHydrated(): boolean {
  return useSyncExternalStore(
    () => () => { },
    () => true,
    () => false
  );
}

function formatLKR(v: number): string {
  return `LKR ${v.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const inputClass =
  'w-full rounded-[10px] border border-brand-line bg-white px-3 py-2 text-[0.9rem] text-brand-ink focus:border-brand-indigo focus:outline-none';

const inputErrorClass =
  'w-full rounded-[10px] border border-brand-berry bg-white px-3 py-2 text-[0.9rem] text-brand-ink focus:border-brand-berry focus:outline-none';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+\s\-()]{7,20}$/;

export function CheckoutClient() {
  const mounted = useHasHydrated();
  const router = useRouter();
  const items = useCartStore((s) => s.items);
  const clearCart = useCartStore((s) => s.clear);
  const token = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const hydrated = useAuthStore((s) => s.hydrated);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [shipping, setShipping] = useState<ShippingForm>(EMPTY_SHIPPING);
  const [touched, setTouched] = useState<Partial<Record<keyof ShippingForm, boolean>>>({});
  const [chosenMethod, setChosenMethod] = useState<PaymentMethod>('PAYHERE');
  const [couponCode, setCouponCode] = useState('');
  const [coupon, setCoupon] = useState<CouponValidation | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [shippingAmount, setShippingAmount] = useState<number | null>(null);
  const [freeThreshold, setFreeThreshold] = useState<number | null>(null);

  const [autoDiscountAmount, setAutoDiscountAmount] = useState(0);
  const [quantityDiscountAmount, setQuantityDiscountAmount] = useState(0);
  const [spendThresholdDiscountAmount, setSpendThresholdDiscountAmount] = useState(0);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Personalised gifts are made to order, so they are paid for in advance.
  const hasGiftCards = items.some((i) => i.giftCard);
  const paymentMethod: PaymentMethod =
    hasGiftCards && chosenMethod === 'COD' ? 'BANK_TRANSFER' : chosenMethod;

  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const couponDiscountAmount = coupon?.discountAmount ?? 0;
  const totalDiscountAmount =
    autoDiscountAmount + quantityDiscountAmount + spendThresholdDiscountAmount + couponDiscountAmount;
  const subtotalAfterDiscount = Math.max(0, subtotal - totalDiscountAmount);

  const total = subtotalAfterDiscount + (shippingAmount ?? 0);

  const emailInvalid = !!shipping.email && !EMAIL_RE.test(shipping.email);

  // A guest's email, once they stop typing it: a once-per-customer coupon is
  // checked against the account that email already has.
  const [guestEmail, setGuestEmail] = useState<string | null>(null);
  useEffect(() => {
    const email = shipping.email.trim();
    const next = !token && EMAIL_RE.test(email) ? email : null;
    const timer = setTimeout(() => setGuestEmail(next), 600);
    return () => clearTimeout(timer);
  }, [shipping.email, token]);
  const couponEmail = coupon ? guestEmail : null;
  const phoneInvalid = !!shipping.phone && !PHONE_RE.test(shipping.phone);

  // Meta Pixel: InitiateCheckout — fires once on mount when cart has items
  useEffect(() => {
    if (items.length === 0) return;
    trackShoppingEvent('InitiateCheckout', subtotal, cartContents(items));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (items.length === 0) return;
    setPreviewLoading(true);
    storefrontApi
      .previewCart(
        {
          items: previewLines(items),
          couponCode: coupon?.code ?? null,
          email: couponEmail,
        },
        token
      )
      .then((result) => {
        setAutoDiscountAmount(result.autoDiscountAmount);
        setQuantityDiscountAmount(result.quantityDiscountAmount);
        setSpendThresholdDiscountAmount(result.spendThresholdDiscountAmount);
        setShippingAmount(result.shippingAmount);
        setFreeThreshold(result.freeShippingThreshold);
        if (result.coupon && !coupon) {
          setCoupon(result.coupon);
        }
      })
      .catch((err: unknown) => {
        // A coupon that stopped applying (e.g. the user just logged in and
        // has used it already) makes the preview fail: drop it and say why,
        // instead of failing later at Place order.
        if (coupon) {
          setCoupon(null);
          setCouponError(err instanceof Error ? err.message : 'This coupon no longer applies');
        } else {
          // e.g. an item sold out since it went in the cart: say so before Place order.
          setError(err instanceof Error ? err.message : 'Unable to price your cart');
        }
      })
      .finally(() => setPreviewLoading(false));
  }, [items, token, coupon?.code, couponEmail]);

  useEffect(() => {
    if (!hydrated || !token) return;
    apiClient
      .get<Address[]>('/api/v1/account/addresses', token)
      .then(async (data) => {
        setAddresses(data);
        const def = data.find((a) => a.isDefault) ?? data[0];
        if (def) {
          setSelectedAddressId(def.id);
          return;
        }
        // No saved address yet: pre-fill from the customer's latest order so a
        // returning customer does not retype everything.
        const [latest] = await storefrontApi.listOrders(token);
        if (!latest) return;
        const s = latest.ship;
        setShipping((prev) => ({
          ...prev,
          fullName: prev.fullName || s.fullName,
          phone: prev.phone || s.phone,
          addressLine1: prev.addressLine1 || s.addressLine1,
          addressLine2: prev.addressLine2 || (s.addressLine2 ?? ''),
          city: prev.city || s.city,
          district: prev.district || s.district,
          postalCode: prev.postalCode || (s.postalCode ?? ''),
        }));
      })
      .catch(() => { });
  }, [token, hydrated]);

  useEffect(() => {
    if (user?.email && !shipping.email) {
      setShipping((prev) => ({
        ...prev,
        email: user.email,
        fullName: prev.fullName || user.fullName || '',
      }));
    }
  }, [user, shipping.email]);

  async function handleApplyCoupon() {
    setCouponError(null);
    const code = couponCode.trim();
    if (!code) {
      setCoupon(null);
      return;
    }
    try {
      const email = shipping.email.trim();
      const result = await storefrontApi.validateCoupon(
        { code, subtotal, email: !token && EMAIL_RE.test(email) ? email : null },
        token
      );
      setCoupon(result);
      toast.success(`Coupon applied: −${formatLKR(result.discountAmount)}`);
    } catch (err) {
      setCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon');
    }
  }

  function buildPayload(): CheckoutInput {
    const base: CheckoutInput = {
      items: items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId ?? null,
        stage1OptionId: i.stage1OptionId ?? null,
        stageSelections: i.stageSelections ?? null,
        quantity: i.quantity,
        giftCard: i.giftCard ?? null,
      })),
      paymentMethod,
      couponCode: coupon?.code ?? null,
      notes: notes.trim() || null,
      meta: getMetaCookies(),
    };
    if (token && selectedAddressId) {
      return { ...base, addressId: selectedAddressId };
    }
    return {
      ...base,
      shippingAddress: {
        fullName: shipping.fullName.trim(),
        phone: shipping.phone.trim(),
        email: shipping.email.trim(),
        addressLine1: shipping.addressLine1.trim(),
        addressLine2: shipping.addressLine2.trim() || null,
        city: shipping.city.trim(),
        district: shipping.district.trim(),
        postalCode: shipping.postalCode.trim() || null,
        country: 'Sri Lanka',
      },
    };
  }

  function validateShippingForm(): string | null {
    if (token && selectedAddressId) return null;
    if (!shipping.email.trim()) return 'Email is required';
    if (!EMAIL_RE.test(shipping.email.trim())) return 'Please enter a valid email address';
    if (!shipping.fullName.trim()) return 'Full name is required';
    if (!shipping.phone.trim()) return 'Phone is required';
    if (!PHONE_RE.test(shipping.phone.trim())) return 'Please enter a valid phone number';
    if (!shipping.addressLine1.trim()) return 'Address is required';
    if (!shipping.city.trim()) return 'City is required';
    if (!shipping.district.trim()) return 'District is required';
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (items.length === 0) return;

    if (token && addresses.length > 0 && !selectedAddressId) {
      setError('Please choose a shipping address');
      return;
    }

    const formErr = validateShippingForm();
    if (formErr) {
      setError(formErr);
      return;
    }

    setSubmitting(true);
    try {
      const result: CheckoutResult = await storefrontApi.placeOrder(buildPayload(), token);
      clearCart();
      const orderNumber = result.order.orderNumber;
      const method = result.order.paymentMethod;
      if (!result.isTestOrder) {
        const purchase = purchaseFromOrder(result.order);
        // Card payments count once PayHere sends the shopper back to the success page.
        if (method === 'PAYHERE') savePendingPurchase(purchase);
        else trackPurchaseOnce(purchase);
      }
      const params = new URLSearchParams();
      if (result.createdAccount) params.set('newAccount', '1');
      const qs = params.toString() ? `?${params}` : '';
      if (method === 'PAYHERE') {
        try {
          const fields = await storefrontApi.startPayHere(orderNumber, token, result.accessKey);
          submitPayHereForm(fields);
          return;
        } catch (payErr) {
          // Keep the reason so the failed page can show it instead of a generic message.
          const failParams = new URLSearchParams(params);
          failParams.set(
            'reason',
            payErr instanceof Error ? payErr.message : 'The payment could not be started'
          );
          router.push(`/checkout/failed/${orderNumber}?${failParams}`);
          return;
        }
      }
      if (method === 'BANK_TRANSFER') {
        // The key lets a guest (not logged in) load the bank details, and keeps
        // working if they refresh or bookmark the page.
        const bankParams = new URLSearchParams(params);
        bankParams.set('key', result.accessKey);
        router.push(`/checkout/bank-transfer/${orderNumber}?${bankParams}`);
        return;
      }
      router.push(`/checkout/success/${orderNumber}${qs}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order');
    } finally {
      setSubmitting(false);
    }
  }

  if (!mounted || !hydrated) {
    return (
      <div className="mx-auto max-w-6xl px-8 py-10">
        <p className="text-brand-ink-soft">Loading checkout…</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-6xl px-8 py-10">
        <h1 className="mb-4 font-chewy text-[2rem] text-brand-indigo">Checkout</h1>
        <div className="rounded-[16px] border border-dashed border-brand-line bg-brand-cream/40 p-10 text-center">
          <p className="mb-4 text-brand-ink-soft">Your cart is empty.</p>
          <Link
            href="/products"
            className="inline-block rounded-full bg-brand-indigo px-5 py-2.5 font-bold text-white"
          >
            Browse products
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-8 py-10">
      <h1 className="mb-6 font-chewy text-[2rem] text-brand-indigo">Checkout</h1>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]"
      >
        <div className="space-y-6">
          {!token && (
            <section className="rounded-[16px] border border-brand-line bg-brand-cream/40 p-5">
              <h2 className="mb-2 font-chewy text-[1.2rem] text-brand-indigo">
                Guest checkout
              </h2>
              <p className="mb-3 text-[0.85rem] text-brand-ink-soft">
                No account? No problem. We&apos;ll create one for you with your email so you can
                track this order.{' '}
                <Link href="/login?next=/checkout" className="font-semibold text-brand-indigo">
                  Sign in instead
                </Link>
                .
              </p>
            </section>
          )}

          <section className="rounded-[16px] border border-brand-line bg-white p-5">
            <h2 className="mb-4 font-chewy text-[1.2rem] text-brand-indigo">
              Shipping address
            </h2>

            {token && addresses.length > 0 && (
              <div className="mb-4 space-y-2">
                {addresses.map((a) => (
                  <label
                    key={a.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-[12px] border p-3 text-[0.9rem] ${
                      selectedAddressId === a.id
                        ? 'border-brand-indigo bg-brand-indigo/5'
                        : 'border-brand-line bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="addr"
                      className="mt-1"
                      checked={selectedAddressId === a.id}
                      onChange={() => setSelectedAddressId(a.id)}
                    />
                    <div>
                      <div className="font-semibold text-brand-ink">
                        {a.fullName}
                        {a.label && (
                          <span className="ml-2 text-[0.72rem] font-normal text-brand-ink-soft">
                            ({a.label})
                          </span>
                        )}
                      </div>
                      <div className="text-brand-ink-soft">
                        {a.addressLine1}
                        {a.addressLine2 ? `, ${a.addressLine2}` : ''}, {a.city},{' '}
                        {a.district}
                      </div>
                      <div className="text-brand-ink-soft">{a.phone}</div>
                    </div>
                  </label>
                ))}
                <Link
                  href="/account/addresses"
                  className="inline-block text-[0.82rem] font-semibold text-brand-indigo hover:underline"
                >
                  + Manage addresses
                </Link>
              </div>
            )}

            {(!token || addresses.length === 0) && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="mb-1 block text-[0.82rem] font-semibold text-brand-ink">
                    Email
                  </label>
                  <input
                    type="email"
                    className={emailInvalid && touched.email ? inputErrorClass : inputClass}
                    value={shipping.email}
                    onChange={(e) => setShipping((s) => ({ ...s, email: e.target.value }))}
                    onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                    placeholder="name@example.com"
                    required
                  />
                  {emailInvalid && touched.email && (
                    <p className="mt-1 text-[0.76rem] text-brand-berry">
                      Please enter a valid email address (e.g. name@example.com)
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-[0.82rem] font-semibold text-brand-ink">
                    Full name
                  </label>
                  <input
                    className={inputClass}
                    value={shipping.fullName}
                    onChange={(e) => setShipping((s) => ({ ...s, fullName: e.target.value }))}
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[0.82rem] font-semibold text-brand-ink">
                    Phone
                  </label>
                  <input
                    className={phoneInvalid && touched.phone ? inputErrorClass : inputClass}
                    value={shipping.phone}
                    onChange={(e) => setShipping((s) => ({ ...s, phone: e.target.value }))}
                    onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                    placeholder="e.g. 0771234567 or +94771234567"
                    required
                  />
                  {phoneInvalid && touched.phone && (
                    <p className="mt-1 text-[0.76rem] text-brand-berry">
                      Please enter a valid phone number (e.g. 0771234567 or +94771234567)
                    </p>
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-[0.82rem] font-semibold text-brand-ink">
                    Address line 1
                  </label>
                  <input
                    className={inputClass}
                    value={shipping.addressLine1}
                    onChange={(e) => setShipping((s) => ({ ...s, addressLine1: e.target.value }))}
                    required
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-[0.82rem] font-semibold text-brand-ink">
                    Address line 2 (optional)
                  </label>
                  <input
                    className={inputClass}
                    value={shipping.addressLine2}
                    onChange={(e) => setShipping((s) => ({ ...s, addressLine2: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[0.82rem] font-semibold text-brand-ink">
                    City
                  </label>
                  <input
                    className={inputClass}
                    value={shipping.city}
                    onChange={(e) => setShipping((s) => ({ ...s, city: e.target.value }))}
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[0.82rem] font-semibold text-brand-ink">
                    District
                  </label>
                  <input
                    className={inputClass}
                    value={shipping.district}
                    onChange={(e) => setShipping((s) => ({ ...s, district: e.target.value }))}
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[0.82rem] font-semibold text-brand-ink">
                    Postal code
                  </label>
                  <input
                    className={inputClass}
                    value={shipping.postalCode}
                    onChange={(e) => setShipping((s) => ({ ...s, postalCode: e.target.value }))}
                  />
                </div>
              </div>
            )}
          </section>

          <section className="rounded-[16px] border border-brand-line bg-white p-5">
            <h2 className="mb-4 font-chewy text-[1.2rem] text-brand-indigo">
              Payment method
            </h2>
            {hasGiftCards && (
              <p className="mb-3 text-[0.85rem] text-brand-ink-soft">
                Your gifts are made specially for you, so cash on delivery isn&apos;t available.
              </p>
            )}
            <div className="space-y-2">
              {(
                [
                  {
                    key: 'PAYHERE',
                    label: 'Card / online payment (PayHere)',
                    hint: 'Secure card payment via PayHere',
                  },
                  {
                    key: 'BANK_TRANSFER',
                    label: 'Bank transfer',
                    hint: "We'll email you the bank details after checkout",
                  },
                  { key: 'COD', label: 'Cash on Delivery', hint: 'Pay when your order arrives' },
                ] as Array<{ key: PaymentMethod; label: string; hint: string; disabled?: boolean }>
              )
                .filter((opt) => !(hasGiftCards && opt.key === 'COD'))
                .map((opt) => (
                <label
                  key={opt.key}
                  className={`flex cursor-pointer items-start gap-3 rounded-[12px] border p-3 ${
                    paymentMethod === opt.key
                      ? 'border-brand-indigo bg-brand-indigo/5'
                      : 'border-brand-line bg-white'
                  } ${opt.disabled ? 'opacity-50' : ''}`}
                >
                  <input
                    type="radio"
                    name="pm"
                    className="mt-1"
                    checked={paymentMethod === opt.key}
                    onChange={() => setChosenMethod(opt.key)}
                    disabled={opt.disabled}
                  />
                  <div>
                    <div className="font-semibold text-brand-ink">{opt.label}</div>
                    <div className="text-[0.82rem] text-brand-ink-soft">{opt.hint}</div>
                  </div>
                </label>
              ))}
            </div>
          </section>

          <section className="rounded-[16px] border border-brand-line bg-white p-5">
            <h2 className="mb-3 font-chewy text-[1.2rem] text-brand-indigo">
              Order notes (optional)
            </h2>
            <textarea
              className={inputClass}
              rows={3}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anything else we should know?"
            />
          </section>
        </div>

        <aside className="h-fit rounded-[16px] border border-brand-line bg-white p-5">
          <h2 className="mb-4 font-chewy text-[1.3rem] text-brand-indigo">Your order</h2>
          <ul className="mb-4 space-y-2">
            {items.map((item) => (
              <li key={item.cartKey} className="flex items-center gap-3">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[8px] bg-brand-cream/40">
                  {item.imageUrl && (
                    <Image
                      src={item.imageUrl}
                      alt={item.name}
                      fill
                      sizes="48px"
                      className="object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[0.85rem] font-semibold text-brand-ink">
                    {item.name}
                  </div>
                  <div className="text-[0.75rem] text-brand-ink-soft">
                    {item.variantLabel ? `${item.variantLabel} · ` : ''}× {item.quantity}
                  </div>
                  {item.giftCard && (
                    <div className="truncate text-[0.75rem] text-brand-ink-soft">
                      Card: {eventLine(item.giftCard)}
                    </div>
                  )}
                </div>
                <div className="text-[0.85rem] font-semibold">
                  {formatLKR(item.price * item.quantity)}
                </div>
              </li>
            ))}
          </ul>

          <div className="mb-4">
            <label className="mb-1 block text-[0.82rem] font-semibold text-brand-ink">
              Coupon code
            </label>
            <div className="flex gap-2">
              <input
                className={inputClass}
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="e.g. WELCOME10"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="rounded-full bg-brand-cream px-3 text-[0.82rem] font-semibold text-brand-ink hover:bg-brand-line"
              >
                Apply
              </button>
            </div>
            {coupon && (
              <p className="mt-1 text-[0.78rem] text-brand-olive">
                {coupon.code}: −{formatLKR(coupon.discountAmount)}
              </p>
            )}
            {couponError && (
              <p className="mt-1 text-[0.78rem] text-brand-berry">{couponError}</p>
            )}
          </div>

          <dl className="mb-4 space-y-2 text-[0.9rem]">
            <div className="flex justify-between">
              <dt className="text-brand-ink-soft">Subtotal</dt>
              <dd>{formatLKR(subtotal)}</dd>
            </div>

            {autoDiscountAmount > 0 && (
              <div className="flex justify-between text-brand-olive">
                <dt>Category discount</dt>
                <dd>−{formatLKR(autoDiscountAmount)}</dd>
              </div>
            )}

            {quantityDiscountAmount > 0 && (
              <div className="flex justify-between text-brand-olive">
                <dt>Quantity discount</dt>
                <dd>−{formatLKR(quantityDiscountAmount)}</dd>
              </div>
            )}

            {spendThresholdDiscountAmount > 0 && (
              <div className="flex justify-between text-brand-olive">
                <dt>Spend reward</dt>
                <dd>−{formatLKR(spendThresholdDiscountAmount)}</dd>
              </div>
            )}

            {couponDiscountAmount > 0 && (
              <div className="flex justify-between text-brand-olive">
                <dt>Coupon ({coupon?.code})</dt>
                <dd>−{formatLKR(couponDiscountAmount)}</dd>
              </div>
            )}

            <div className="flex justify-between">
              <dt className="text-brand-ink-soft">Shipping</dt>
              <dd>
                {shippingAmount === null ? (
                  '—'
                ) : shippingAmount === 0 ? (
                  <span className="font-semibold text-brand-olive">Free</span>
                ) : (
                  formatLKR(shippingAmount)
                )}
              </dd>
            </div>
            {previewLoading && (
              <div className="text-[0.76rem] text-brand-ink-soft">Calculating discounts…</div>
            )}

            <div className="flex justify-between border-t border-brand-line pt-2 text-[1rem] font-bold">
              <dt>Total</dt>
              <dd>{formatLKR(total)}</dd>
            </div>
          </dl>

          <div className="mb-4">
            <FreeDeliveryNudge
              subtotalAfterDiscount={subtotalAfterDiscount}
              threshold={freeThreshold}
              shippingAmount={shippingAmount}
              suggestions
            />
          </div>

          {error && (
            <p className="mb-3 rounded-[10px] border border-brand-berry/30 bg-brand-berry/5 px-3 py-2 text-[0.82rem] text-brand-berry">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-brand-indigo px-5 py-3 text-[0.95rem] font-bold text-white hover:bg-brand-indigo/90 disabled:opacity-60"
          >
            {submitting ? 'Placing order…' : 'Place order'}
          </button>
          <p className="mt-3 text-center text-[0.75rem] text-brand-ink-soft">
            By placing your order you agree to our terms.
          </p>
        </aside>
      </form>
    </div>
  );
}