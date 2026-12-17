'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ProductPicker } from '@/components/features/admin/ProductPicker';
import { adminApi } from '@/lib/adminApi';
import { GIFT_CARD_MIN_GIFTS, READY_MADE_MESSAGES } from '@/lib/giftCard';
import { GIFT_CARD_DESIGNS } from '@/lib/giftCardDesigns';
import { ORDER_CHANNEL_LABEL, PAYMENT_METHOD_LABEL, formatLKR } from '@/lib/orderStatus';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import type {
  AdminProduct,
  CustomerLookup,
  ManualOrderChannel,
  ManualOrderInput,
  ManualOrderLine,
  ManualPaymentMethod,
} from '@/types/admin';

const CHANNELS: ManualOrderChannel[] = [
  'WHATSAPP',
  'FACEBOOK',
  'INSTAGRAM',
  'PHONE',
  'IN_PERSON',
  'OTHER',
];
const PAYMENT_METHODS: ManualPaymentMethod[] = ['COD', 'BANK_TRANSFER', 'CASH', 'CARD'];
const STATUSES: Array<{ value: ManualOrderInput['status']; label: string; hint: string }> = [
  { value: 'PROCESSING', label: 'Confirmed', hint: 'To pack and send' },
  { value: 'PENDING_PAYMENT', label: 'Waiting for payment', hint: 'Not packed until paid' },
  { value: 'SHIPPED', label: 'Shipped', hint: 'Already with the courier' },
  { value: 'DELIVERED', label: 'Delivered', hint: 'Handed over already' },
];
const DISTRICTS = [
  'Ampara',
  'Anuradhapura',
  'Badulla',
  'Batticaloa',
  'Colombo',
  'Galle',
  'Gampaha',
  'Hambantota',
  'Jaffna',
  'Kalutara',
  'Kandy',
  'Kegalle',
  'Kilinochchi',
  'Kurunegala',
  'Mannar',
  'Matale',
  'Matara',
  'Monaragala',
  'Mullaitivu',
  'Nuwara Eliya',
  'Polonnaruwa',
  'Puttalam',
  'Ratnapura',
  'Trincomalee',
  'Vavuniya',
];

interface CardDraft {
  designId: string;
  childName: string;
  age: string;
  partyDate: string;
  message: string;
}

interface LineDraft {
  key: number;
  productId: string;
  variantId: string;
  packId: string;
  /** Characters chosen for one pack: option id -> count. */
  characters: Record<string, number>;
  quantity: number;
  /** Empty means the catalogue price. */
  priceText: string;
  /** What this line cost the shop, e.g. a custom kit; super admin only. Blank uses the product cost. */
  costText: string;
  /** What was agreed, e.g. for a custom kit; added to the item name. */
  details: string;
  card: CardDraft | null;
}

const input =
  'w-full rounded-[10px] border border-brand-line bg-white px-3 py-2 text-[0.88rem] text-brand-ink outline-none transition focus:border-brand-indigo focus:ring-2 focus:ring-brand-indigo/15';
const label = 'mb-1 block text-[0.76rem] font-semibold text-brand-ink-soft';

let nextKey = 1;
const newLine = (): LineDraft => ({
  key: nextKey++,
  productId: '',
  variantId: '',
  packId: '',
  characters: {},
  quantity: 1,
  priceText: '',
  costText: '',
  details: '',
  card: null,
});

function Section({
  step,
  title,
  hint,
  children,
}: {
  step: number;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[20px] border border-brand-line bg-white p-5 shadow-[0_1px_2px_rgba(28,21,48,0.04),0_12px_32px_-18px_rgba(27,11,128,0.18)] sm:p-6">
      <header className="mb-4 flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-indigo text-[0.8rem] font-bold text-white">
          {step}
        </span>
        <div>
          <h2 className="font-chewy text-[1.2rem] leading-tight text-brand-indigo">{title}</h2>
          {hint && <p className="mt-0.5 text-[0.8rem] text-brand-ink-soft">{hint}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'rounded-full px-3.5 py-1.5 text-[0.82rem] font-semibold transition-colors',
        active
          ? 'bg-brand-indigo text-white'
          : 'border border-brand-line bg-white text-brand-ink hover:bg-brand-cream',
      )}
    >
      {children}
    </button>
  );
}

/** Pack (stage 0) and characters (stage 1) of a multi-stage product. */
function stagesOf(product: AdminProduct) {
  const sorted = [...product.variantStages].sort((a, b) => a.stageOrder - b.stageOrder);
  const packs = (sorted[0]?.options ?? []).filter((o) => o.isActive);
  const characters = (sorted[1]?.options ?? []).filter((o) => o.isActive);
  return { packs, characters };
}

/** Catalogue unit price, stock limit and a short description of the choice. */
function lineInfo(line: LineDraft, product: AdminProduct | undefined) {
  if (!product) return { price: 0, stock: 0, problem: 'Choose a product' };
  if (product.hasMultiStageVariants) {
    const { packs, characters } = stagesOf(product);
    const pack = packs.find((p) => p.id === line.packId);
    if (!pack) return { price: product.price, stock: 0, problem: 'Choose a pack' };
    const packSize = pack.selectCount ?? 1;
    const chosen = Object.values(line.characters).reduce((a, b) => a + b, 0);
    const short = characters.find(
      (c) => (line.characters[c.id] ?? 0) * line.quantity > c.stockQuantity,
    );
    return {
      price: pack.priceOverride ?? product.price,
      stock: Infinity,
      packSize,
      chosen,
      problem:
        chosen !== packSize
          ? `Pick ${packSize} character${packSize === 1 ? '' : 's'} per pack (${chosen} chosen)`
          : short
            ? `Only ${short.stockQuantity} left of ${short.label}`
            : null,
    };
  }
  const activeVariants = product.variants.filter((v) => v.isActive);
  if (activeVariants.length > 0) {
    const variant = activeVariants.find((v) => v.id === line.variantId);
    if (!variant) return { price: product.price, stock: 0, problem: 'Choose an option' };
    return {
      price: variant.price,
      stock: variant.stockQuantity,
      problem:
        line.quantity > variant.stockQuantity ? `Only ${variant.stockQuantity} in stock` : null,
    };
  }
  return {
    price: product.price,
    stock: product.stockQuantity,
    problem:
      line.quantity > product.stockQuantity ? `Only ${product.stockQuantity} in stock` : null,
  };
}

function money(v: number) {
  return formatLKR(v);
}

export function NewOrderClient() {
  const router = useRouter();
  const token = useAuthStore((s) => s.accessToken);
  const hydrated = useAuthStore((s) => s.hydrated);
  const isSuperAdmin = useAuthStore((s) => s.user?.role === 'super_admin');

  const [products, setProducts] = useState<AdminProduct[] | null>(null);
  const [shippingRule, setShippingRule] = useState({ cost: 350, freeFrom: 5000 });
  const [loadError, setLoadError] = useState<string | null>(null);

  const [channel, setChannel] = useState<ManualOrderChannel>('WHATSAPP');
  const [customer, setCustomer] = useState({ fullName: '', phone: '', email: '' });
  const [lookup, setLookup] = useState<CustomerLookup | null>(null);
  const [fulfilment, setFulfilment] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY');
  const [address, setAddress] = useState({
    addressLine1: '',
    addressLine2: '',
    city: '',
    district: '',
    postalCode: '',
  });
  const [lines, setLines] = useState<LineDraft[]>(() => [newLine()]);
  const [discountText, setDiscountText] = useState('');
  const [shippingText, setShippingText] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<ManualPaymentMethod>('COD');
  const [paid, setPaid] = useState(false);
  const [statusChoice, setStatusChoice] = useState<ManualOrderInput['status'] | null>(null);
  const [placedAt, setPlacedAt] = useState('');
  const [notes, setNotes] = useState('');
  const [sendConfirmation, setSendConfirmation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    adminApi
      .listProducts(token)
      .then((all) =>
        // Hidden products (e.g. custom kits) can be ordered here, never on the website.
        setProducts([...all].sort((a, b) => a.name.localeCompare(b.name))),
      )
      .catch((err: Error) => setLoadError(err.message));
    adminApi
      .getSettings(token)
      .then((s) =>
        setShippingRule({ cost: s.defaultShippingCost, freeFrom: s.freeShippingThreshold }),
      )
      .catch(() => undefined);
  }, [token, hydrated]);

  // Repeat customers: look up the phone number once it is complete.
  const phoneDigits = customer.phone.replace(/\D/g, '');
  useEffect(() => {
    if (!hydrated || phoneDigits.length < 9) return;
    let ignore = false;
    const t = setTimeout(() => {
      adminApi
        .customerLookup(phoneDigits, token)
        .then((found) => !ignore && setLookup(found))
        .catch(() => undefined);
    }, 450);
    return () => {
      ignore = true;
      clearTimeout(t);
    };
  }, [phoneDigits, token, hydrated]);
  const shownLookup = phoneDigits.length >= 9 ? lookup : null;

  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products]);

  const priced = lines.map((line) => {
    const product = byId.get(line.productId);
    const info = lineInfo(line, product);
    const custom = line.priceText.trim() === '' ? null : Number(line.priceText);
    const unit = custom !== null && Number.isFinite(custom) && custom >= 0 ? custom : info.price;
    return {
      line,
      product,
      info,
      custom,
      unit,
      total: Math.round(unit * line.quantity * 100) / 100,
    };
  });
  const subtotal = priced.reduce((a, p) => a + p.total, 0);
  const discount = Math.max(0, Number(discountText) || 0);
  const autoShipping = (() => {
    if (fulfilment === 'PICKUP' || subtotal === 0) return 0;
    if (subtotal - discount >= shippingRule.freeFrom) return 0;
    const costs = priced.map((p) => p.product?.shippingCost).filter((c): c is number => c != null);
    return costs.length ? Math.max(...costs) : shippingRule.cost;
  })();
  const shipping = shippingText === null ? autoShipping : Math.max(0, Number(shippingText) || 0);
  const total = Math.max(0, subtotal - discount) + shipping;

  const suggestedStatus: ManualOrderInput['status'] = paid
    ? fulfilment === 'PICKUP'
      ? 'DELIVERED'
      : 'PROCESSING'
    : paymentMethod === 'BANK_TRANSFER'
      ? 'PENDING_PAYMENT'
      : 'PROCESSING';
  const status = statusChoice ?? suggestedStatus;
  const hasEmail = customer.email.trim() !== '';

  const updateLine = (key: number, patch: Partial<LineDraft>) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const applyLookup = () => {
    if (!shownLookup) return;
    setCustomer((c) => ({
      fullName: c.fullName || shownLookup.fullName,
      phone: c.phone,
      email: c.email || shownLookup.email || '',
    }));
    if (shownLookup.address) {
      setFulfilment('DELIVERY');
      setAddress({
        addressLine1: shownLookup.address.addressLine1,
        addressLine2: shownLookup.address.addressLine2 ?? '',
        city: shownLookup.address.city,
        district: shownLookup.address.district,
        postalCode: shownLookup.address.postalCode ?? '',
      });
    }
  };

  const problems = (): string | null => {
    if (!customer.fullName.trim()) return 'Add the customer’s name';
    if (phoneDigits.length < 9) return 'Add the customer’s phone number';
    if (
      fulfilment === 'DELIVERY' &&
      (!address.addressLine1.trim() || !address.city.trim() || !address.district.trim())
    ) {
      return 'Add the delivery address (street, city and district)';
    }
    for (const p of priced) {
      const name = p.product?.name ?? 'an item';
      if (p.product && p.line.quantity < 1) return `${name}: enter a quantity`;
      if (p.info.problem) return `${name}: ${p.info.problem}`;
      if (p.custom !== null && !(p.custom >= 0)) return `${name}: the price is not a number`;
      if (p.line.card) {
        const c = p.line.card;
        if (p.line.quantity < GIFT_CARD_MIN_GIFTS)
          return `${name}: thank-you cards need ${GIFT_CARD_MIN_GIFTS} or more`;
        if (!c.childName.trim() || !c.partyDate || !c.message.trim()) {
          return `${name}: fill in the child’s name, party date and message for the cards`;
        }
      }
    }
    for (const { line, product } of priced) {
      const cost = line.costText.trim();
      if (cost !== '' && !(Number(cost) >= 0)) {
        return `${product?.name ?? 'An item'}: the cost must be a number`;
      }
    }
    if (discount > subtotal) return 'The discount is more than the items total';
    if (paid && status === 'PENDING_PAYMENT') return 'A paid order cannot be waiting for payment';
    return null;
  };

  const submit = async () => {
    const problem = problems();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSaving(true);
    const items: ManualOrderLine[] = priced.map(({ line, product, custom }) => {
      const multi = product?.hasMultiStageVariants;
      return {
        productId: line.productId,
        variantId: !multi && line.variantId ? line.variantId : null,
        stage1OptionId: multi ? line.packId : null,
        stageSelections: multi
          ? Object.entries(line.characters)
              .filter(([, n]) => n > 0)
              .map(([optionId, quantity]) => ({ optionId, quantity }))
          : null,
        quantity: line.quantity,
        unitPrice: custom,
        details: line.details.trim() || null,
        ...(isSuperAdmin && line.costText.trim() !== '' && { unitCost: Number(line.costText) }),
        giftCard: line.card
          ? {
              designId: line.card.designId,
              childName: line.card.childName.trim(),
              age: line.card.age ? Number(line.card.age) : null,
              partyDate: line.card.partyDate,
              message: line.card.message.trim(),
            }
          : null,
      };
    });
    const body: ManualOrderInput = {
      channel,
      customer: {
        fullName: customer.fullName.trim(),
        phone: customer.phone.trim(),
        email: customer.email.trim() || null,
      },
      fulfilment,
      address:
        fulfilment === 'DELIVERY'
          ? {
              addressLine1: address.addressLine1.trim(),
              addressLine2: address.addressLine2.trim() || null,
              city: address.city.trim(),
              district: address.district.trim(),
              postalCode: address.postalCode.trim() || null,
            }
          : null,
      items,
      discountAmount: discount,
      shippingAmount: shipping,
      paymentMethod,
      paid,
      status,
      placedAt: placedAt ? new Date(placedAt).toISOString() : null,
      notes: notes.trim() || null,
      sendConfirmation: sendConfirmation && hasEmail,
    };
    try {
      const result = await adminApi.createOrder(body, token);
      toast.success(`Order ${result.orderNumber} added`);
      router.push(`/admin/orders/${result.orderNumber}`);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <p className="rounded-[12px] border border-brand-berry/30 bg-brand-berry/5 px-4 py-3 text-brand-berry">
        {loadError}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href="/admin/orders"
            className="text-[0.82rem] font-semibold text-brand-indigo hover:underline"
          >
            ← Orders
          </Link>
          <h1 className="mt-1 font-chewy text-[2rem] leading-none text-brand-indigo">New order</h1>
          <p className="mt-1.5 text-[0.84rem] text-brand-ink-soft">
            For orders taken on WhatsApp, Facebook, a phone call or in person. Stock is taken and
            the order joins the usual list.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          <Section step={1} title="Where did the order come from?">
            <div className="flex flex-wrap gap-2">
              {CHANNELS.map((c) => (
                <Chip key={c} active={channel === c} onClick={() => setChannel(c)}>
                  {ORDER_CHANNEL_LABEL[c]}
                </Chip>
              ))}
            </div>
          </Section>

          <Section
            step={2}
            title="Customer"
            hint="Type the phone number first: a returning customer’s details can be filled in for you."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={label} htmlFor="no-phone">
                  Phone / WhatsApp *
                </label>
                <input
                  id="no-phone"
                  className={input}
                  inputMode="tel"
                  placeholder="077 123 4567"
                  value={customer.phone}
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                />
              </div>
              <div>
                <label className={label} htmlFor="no-name">
                  Name *
                </label>
                <input
                  id="no-name"
                  className={input}
                  value={customer.fullName}
                  onChange={(e) => setCustomer({ ...customer, fullName: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={label} htmlFor="no-email">
                  Email (optional)
                </label>
                <input
                  id="no-email"
                  className={input}
                  type="email"
                  placeholder="Leave empty if they have none"
                  value={customer.email}
                  onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                />
              </div>
            </div>
            {shownLookup && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-brand-sky/40 bg-brand-sky/10 px-4 py-3 text-[0.84rem]">
                <span className="text-brand-ink">
                  <strong>Returning customer:</strong> {shownLookup.fullName} ·{' '}
                  {shownLookup.orderCount} {shownLookup.orderCount === 1 ? 'order' : 'orders'}, last{' '}
                  <Link
                    href={`/admin/orders/${shownLookup.lastOrderNumber}`}
                    className="font-semibold text-brand-indigo underline"
                    target="_blank"
                  >
                    {shownLookup.lastOrderNumber}
                  </Link>
                </span>
                <button
                  type="button"
                  onClick={applyLookup}
                  className="rounded-full bg-brand-indigo px-3.5 py-1.5 text-[0.8rem] font-semibold text-white hover:bg-brand-indigo-deep"
                >
                  Use saved details
                </button>
              </div>
            )}
          </Section>

          <Section step={3} title="Delivery">
            <div className="mb-4 flex flex-wrap gap-2">
              <Chip active={fulfilment === 'DELIVERY'} onClick={() => setFulfilment('DELIVERY')}>
                Deliver to an address
              </Chip>
              <Chip active={fulfilment === 'PICKUP'} onClick={() => setFulfilment('PICKUP')}>
                Collected in person
              </Chip>
            </div>
            {fulfilment === 'DELIVERY' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={label} htmlFor="no-a1">
                    Address *
                  </label>
                  <input
                    id="no-a1"
                    className={input}
                    value={address.addressLine1}
                    onChange={(e) => setAddress({ ...address, addressLine1: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={label} htmlFor="no-a2">
                    Address line 2
                  </label>
                  <input
                    id="no-a2"
                    className={input}
                    value={address.addressLine2}
                    onChange={(e) => setAddress({ ...address, addressLine2: e.target.value })}
                  />
                </div>
                <div>
                  <label className={label} htmlFor="no-city">
                    City *
                  </label>
                  <input
                    id="no-city"
                    className={input}
                    value={address.city}
                    onChange={(e) => setAddress({ ...address, city: e.target.value })}
                  />
                </div>
                <div>
                  <label className={label} htmlFor="no-district">
                    District *
                  </label>
                  <input
                    id="no-district"
                    className={input}
                    list="no-districts"
                    value={address.district}
                    onChange={(e) => setAddress({ ...address, district: e.target.value })}
                  />
                  <datalist id="no-districts">
                    {DISTRICTS.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className={label} htmlFor="no-postal">
                    Postal code
                  </label>
                  <input
                    id="no-postal"
                    className={input}
                    value={address.postalCode}
                    onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                  />
                </div>
              </div>
            ) : (
              <p className="text-[0.84rem] text-brand-ink-soft">
                No parcel to send: delivery is free and no address is needed.
              </p>
            )}
          </Section>

          <Section
            step={4}
            title="Items"
            hint="Prices come from the shop. Type a different price if you agreed one with the customer."
          >
            {!products && <p className="text-[0.88rem] text-brand-ink-soft">Loading products…</p>}
            {products && (
              <div className="space-y-3">
                {priced.map(({ line, product, info, total: lineTotal }, idx) => {
                  const variants = product?.variants.filter((v) => v.isActive) ?? [];
                  const stages = product?.hasMultiStageVariants ? stagesOf(product) : null;
                  const pack = stages?.packs.find((p) => p.id === line.packId);
                  return (
                    <div
                      key={line.key}
                      className="rounded-[14px] border border-brand-line bg-brand-paper/60 p-4"
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-2 text-[0.78rem] font-bold text-brand-ink-soft">
                          {idx + 1}.
                        </span>
                        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-12">
                          <div className="sm:col-span-6">
                            <label className={label}>Product</label>
                            <ProductPicker
                              products={products}
                              value={line.productId}
                              onChange={(productId) =>
                                updateLine(line.key, {
                                  productId,
                                  variantId: '',
                                  packId: '',
                                  characters: {},
                                  card: null,
                                })
                              }
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className={label}>Qty</label>
                            <input
                              className={input}
                              type="number"
                              min={1}
                              max={99}
                              value={line.quantity || ''}
                              onChange={(e) =>
                                updateLine(line.key, {
                                  // Empty while typing; checked when saving.
                                  quantity: Math.min(
                                    99,
                                    Math.max(0, Math.floor(Number(e.target.value) || 0)),
                                  ),
                                })
                              }
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className={label}>Unit price</label>
                            <input
                              className={input}
                              inputMode="decimal"
                              placeholder={product ? String(info.price) : ''}
                              value={line.priceText}
                              onChange={(e) => updateLine(line.key, { priceText: e.target.value })}
                            />
                          </div>
                          <div className="flex items-end justify-end sm:col-span-2">
                            <span className="pb-2 text-[0.92rem] font-bold text-brand-ink">
                              {money(lineTotal)}
                            </span>
                          </div>

                          {variants.length > 0 && !stages && (
                            <div className="sm:col-span-12">
                              <label className={label}>Option</label>
                              <div className="flex flex-wrap gap-2">
                                {variants.map((v) => (
                                  <Chip
                                    key={v.id}
                                    active={line.variantId === v.id}
                                    onClick={() => updateLine(line.key, { variantId: v.id })}
                                  >
                                    {v.label} · {money(v.price)}
                                    <span className="ml-1 opacity-60">({v.stockQuantity})</span>
                                  </Chip>
                                ))}
                              </div>
                            </div>
                          )}

                          {stages && (
                            <div className="space-y-3 sm:col-span-12">
                              <div>
                                <label className={label}>Pack</label>
                                <div className="flex flex-wrap gap-2">
                                  {stages.packs.map((p) => (
                                    <Chip
                                      key={p.id}
                                      active={line.packId === p.id}
                                      onClick={() =>
                                        updateLine(line.key, { packId: p.id, characters: {} })
                                      }
                                    >
                                      {p.label} · {money(p.priceOverride ?? product!.price)}
                                    </Chip>
                                  ))}
                                </div>
                              </div>
                              {pack && (
                                <div>
                                  <label className={label}>
                                    Characters per pack ({info.chosen ?? 0} of {info.packSize})
                                  </label>
                                  <div className="grid gap-2 sm:grid-cols-2">
                                    {stages.characters.map((c) => (
                                      <div
                                        key={c.id}
                                        className="flex items-center justify-between gap-2 rounded-[10px] border border-brand-line bg-white px-3 py-1.5"
                                      >
                                        <span className="truncate text-[0.84rem] text-brand-ink">
                                          {c.label}{' '}
                                          <span className="text-brand-ink-soft">
                                            ({c.stockQuantity} left)
                                          </span>
                                        </span>
                                        <input
                                          type="number"
                                          min={0}
                                          max={20}
                                          aria-label={`${c.label} per pack`}
                                          className="w-16 rounded-[8px] border border-brand-line px-2 py-1 text-right text-[0.84rem]"
                                          value={line.characters[c.id] ?? 0}
                                          onChange={(e) =>
                                            updateLine(line.key, {
                                              characters: {
                                                ...line.characters,
                                                [c.id]: Math.max(0, Number(e.target.value) || 0),
                                              },
                                            })
                                          }
                                        />
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {product && (
                            <div className={isSuperAdmin ? 'sm:col-span-9' : 'sm:col-span-12'}>
                              <label className={label}>
                                Details (optional) — printed on the order and invoice
                              </label>
                              <input
                                className={input}
                                maxLength={120}
                                placeholder={
                                  product.isActive
                                    ? 'e.g. gift wrapped'
                                    : 'e.g. dinosaur theme, 15 pieces, name Senuri'
                                }
                                value={line.details}
                                onChange={(e) => updateLine(line.key, { details: e.target.value })}
                              />
                            </div>
                          )}
                          {product && isSuperAdmin && (
                            <div className="sm:col-span-3">
                              <label className={label}>Cost each (only you see this)</label>
                              <input
                                className={input}
                                inputMode="decimal"
                                placeholder={product.isActive ? 'Product cost' : 'What it cost you'}
                                value={line.costText}
                                onChange={(e) => updateLine(line.key, { costText: e.target.value })}
                              />
                            </div>
                          )}

                          {product?.isPersonalizable && (
                            <div className="sm:col-span-12">
                              <label className="flex items-center gap-2 text-[0.84rem] font-semibold text-brand-ink">
                                <input
                                  type="checkbox"
                                  checked={!!line.card}
                                  onChange={(e) =>
                                    updateLine(line.key, {
                                      card: e.target.checked
                                        ? {
                                            designId: GIFT_CARD_DESIGNS[0].id,
                                            childName: '',
                                            age: '',
                                            partyDate: '',
                                            message: READY_MADE_MESSAGES[0],
                                          }
                                        : null,
                                    })
                                  }
                                />
                                Print thank-you cards ({GIFT_CARD_MIN_GIFTS}+ gifts)
                              </label>
                              {line.card && (
                                <div className="mt-3 grid gap-3 rounded-[12px] border border-brand-line bg-white p-3 sm:grid-cols-4">
                                  <div className="sm:col-span-2">
                                    <label className={label}>Design</label>
                                    <select
                                      className={input}
                                      value={line.card.designId}
                                      onChange={(e) =>
                                        updateLine(line.key, {
                                          card: { ...line.card!, designId: e.target.value },
                                        })
                                      }
                                    >
                                      {GIFT_CARD_DESIGNS.map((d) => (
                                        <option key={d.id} value={d.id}>
                                          {d.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className={label}>Child’s name</label>
                                    <input
                                      className={input}
                                      maxLength={24}
                                      value={line.card.childName}
                                      onChange={(e) =>
                                        updateLine(line.key, {
                                          card: { ...line.card!, childName: e.target.value },
                                        })
                                      }
                                    />
                                  </div>
                                  <div>
                                    <label className={label}>Turning (age)</label>
                                    <input
                                      className={input}
                                      type="number"
                                      min={1}
                                      max={18}
                                      value={line.card.age}
                                      onChange={(e) =>
                                        updateLine(line.key, {
                                          card: { ...line.card!, age: e.target.value },
                                        })
                                      }
                                    />
                                  </div>
                                  <div>
                                    <label className={label}>Party date</label>
                                    <input
                                      className={input}
                                      type="date"
                                      value={line.card.partyDate}
                                      onChange={(e) =>
                                        updateLine(line.key, {
                                          card: { ...line.card!, partyDate: e.target.value },
                                        })
                                      }
                                    />
                                  </div>
                                  <div className="sm:col-span-3">
                                    <label className={label}>Message</label>
                                    <input
                                      className={input}
                                      maxLength={120}
                                      value={line.card.message}
                                      onChange={(e) =>
                                        updateLine(line.key, {
                                          card: { ...line.card!, message: e.target.value },
                                        })
                                      }
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {product && info.problem && (
                            <p className="text-[0.78rem] font-semibold text-brand-berry sm:col-span-12">
                              {info.problem}
                            </p>
                          )}
                        </div>
                        {lines.length > 1 && (
                          <button
                            type="button"
                            aria-label="Remove item"
                            onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
                            className="mt-6 h-8 w-8 shrink-0 rounded-full border border-brand-line text-brand-ink-soft hover:bg-brand-cream"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setLines((all) => [...all, newLine()])}
                  className="rounded-full border border-dashed border-brand-indigo/40 px-4 py-2 text-[0.84rem] font-semibold text-brand-indigo hover:bg-brand-cream"
                >
                  + Add another item
                </button>
              </div>
            )}
          </Section>

          <Section step={5} title="Notes" hint="Only staff see these.">
            <textarea
              className={cn(input, 'min-h-[84px]')}
              maxLength={1000}
              placeholder="e.g. Wants it before Friday; gift wrap"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Section>
        </div>

        <aside className="min-w-0 lg:col-span-4">
          <div className="space-y-5 rounded-[20px] border border-brand-line bg-white p-5 shadow-[0_1px_2px_rgba(28,21,48,0.04),0_12px_32px_-18px_rgba(27,11,128,0.18)] lg:sticky lg:top-6">
            <div>
              <h2 className="font-chewy text-[1.2rem] text-brand-indigo">Summary</h2>
              <dl className="mt-3 space-y-2 text-[0.88rem]">
                <div className="flex justify-between">
                  <dt className="text-brand-ink-soft">Items</dt>
                  <dd className="font-semibold text-brand-ink">{money(subtotal)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-brand-ink-soft">Discount</dt>
                  <dd>
                    <input
                      className="w-28 rounded-[8px] border border-brand-line px-2 py-1 text-right text-[0.86rem]"
                      inputMode="decimal"
                      placeholder="0"
                      aria-label="Discount"
                      value={discountText}
                      onChange={(e) => setDiscountText(e.target.value)}
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-brand-ink-soft">
                    Delivery{' '}
                    {shippingText !== null && (
                      <button
                        type="button"
                        onClick={() => setShippingText(null)}
                        className="text-[0.74rem] font-semibold text-brand-indigo hover:underline"
                      >
                        (auto)
                      </button>
                    )}
                  </dt>
                  <dd>
                    <input
                      className="w-28 rounded-[8px] border border-brand-line px-2 py-1 text-right text-[0.86rem]"
                      inputMode="decimal"
                      aria-label="Delivery fee"
                      value={shippingText ?? String(autoShipping)}
                      onChange={(e) => setShippingText(e.target.value)}
                    />
                  </dd>
                </div>
                <div className="flex justify-between border-t border-brand-line pt-3 text-[1.05rem]">
                  <dt className="font-bold text-brand-ink">Total</dt>
                  <dd className="font-bold text-brand-indigo">{money(total)}</dd>
                </div>
              </dl>
            </div>

            <div>
              <label className={label} htmlFor="no-pay">
                Payment
              </label>
              <select
                id="no-pay"
                className={input}
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as ManualPaymentMethod)}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
              <label className="mt-2 flex items-center gap-2 text-[0.86rem] font-semibold text-brand-ink">
                <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
                Already paid
              </label>
            </div>

            <div>
              <label className={label} htmlFor="no-status">
                Status
              </label>
              <select
                id="no-status"
                className={input}
                value={status}
                onChange={(e) => setStatusChoice(e.target.value as ManualOrderInput['status'])}
              >
                {STATUSES.filter((s) => !(paid && s.value === 'PENDING_PAYMENT')).map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label} — {s.hint}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={label} htmlFor="no-date">
                Order date (if it was earlier)
              </label>
              <input
                id="no-date"
                className={input}
                type="datetime-local"
                value={placedAt}
                onChange={(e) => setPlacedAt(e.target.value)}
              />
            </div>

            <label
              className={cn(
                'flex items-start gap-2 text-[0.84rem]',
                hasEmail ? 'text-brand-ink' : 'text-brand-ink-soft/60',
              )}
            >
              <input
                type="checkbox"
                className="mt-1"
                disabled={!hasEmail}
                checked={sendConfirmation && hasEmail}
                onChange={(e) => setSendConfirmation(e.target.checked)}
              />
              <span>
                Email the customer an order confirmation
                {!hasEmail && <span className="block text-[0.74rem]">Needs an email address</span>}
              </span>
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-[10px] border border-brand-berry/30 bg-brand-berry/5 px-3 py-2 text-[0.82rem] font-semibold text-brand-berry"
              >
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={submit}
              disabled={saving || !products}
              className="w-full rounded-[14px] bg-brand-indigo py-3 text-[0.95rem] font-bold text-white shadow-[0_10px_24px_-12px_rgba(27,11,128,0.7)] transition hover:bg-brand-indigo-deep disabled:opacity-50"
            >
              {saving ? 'Saving…' : `Add order · ${money(total)}`}
            </button>
            <p className="text-center text-[0.74rem] text-brand-ink-soft">
              Takes the items out of stock. Not sent to Meta ads.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
