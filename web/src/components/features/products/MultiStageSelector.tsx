'use client';

import {
  anyCharacterInStock,
  inAdminOrder,
  packSize,
  packStages,
  setCharacterQuantity,
  totalChosen,
  type CharacterQuantities,
} from '@/lib/packSelection';

export interface StageOption {
  id: string;
  label: string;
  selectCount?: number | null;
  priceOverride?: number | null;
  stockQuantity: number;
  imageUrl?: string | null;
  sortOrder: number;
}

export type VariantStageOption = StageOption;

export interface VariantStage {
  id: string;
  stageOrder: number;
  label: string;
  maxSelect: number;
  options: StageOption[];
}

interface Props {
  stages: VariantStage[];
  /** The chosen pack (a stage-1 option), or null when nothing can be chosen. */
  packId: string | null;
  quantities: CharacterQuantities;
  onPackChange: (packId: string) => void;
  onQuantitiesChange: (quantities: CharacterQuantities) => void;
}

function formatPrice(p: number) {
  return `Rs. ${p.toLocaleString('en-LK')}`;
}

/**
 * Pack and character picker for multi-stage products. Every pack stays on
 * screen and the characters show at once, so a shopper can switch packs with
 * one tap; the product page owns the state and its main button adds the pack.
 */
export function MultiStageSelector({ stages, packId, quantities, onPackChange, onQuantitiesChange }: Props) {
  const { packs, characters } = packStages(stages);
  if (!packs || !characters) return null;

  const pack = packs.options.find((o) => o.id === packId) ?? null;
  const size = packSize(pack);
  const chosen = totalChosen(quantities);
  const remaining = size - chosen;
  const available = anyCharacterInStock(characters);

  return (
    <div className="space-y-5">
      <div>
        <p id="pack-heading" className="mb-2 text-[0.84rem] font-semibold text-brand-ink">
          {packs.label}
        </p>
        <div role="radiogroup" aria-labelledby="pack-heading" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
          {inAdminOrder(packs.options).map((opt) => {
            const selected = opt.id === packId;
            const count = packSize(opt);
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!available}
                onClick={() => onPackChange(opt.id)}
                className={[
                  'rounded-[12px] border-2 px-3 py-2.5 text-left transition-colors',
                  !available
                    ? 'cursor-not-allowed border-brand-line bg-brand-cream/40 opacity-60'
                    : selected
                      ? 'border-brand-indigo bg-brand-indigo/5'
                      : 'border-brand-line bg-white hover:border-brand-indigo/50',
                ].join(' ')}
              >
                <span className="block text-[0.86rem] font-bold leading-tight text-brand-ink">{opt.label}</span>
                <span className="mt-0.5 block text-[0.78rem] text-brand-ink-soft">
                  {opt.priceOverride != null
                    ? formatPrice(opt.priceOverride)
                    : `${count} character${count > 1 ? 's' : ''}`}
                </span>
              </button>
            );
          })}
        </div>
        {!available && (
          <p className="mt-2 text-[0.8rem] font-semibold text-brand-berry">All characters are out of stock.</p>
        )}
      </div>

      {pack && (
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <p className="text-[0.84rem] font-semibold text-brand-ink">
              {size === 1 ? 'Choose your character' : `Choose ${size} characters`}
            </p>
            <span
              aria-live="polite"
              className={[
                'shrink-0 rounded-full px-2.5 py-1 text-[0.74rem] font-bold',
                remaining === 0 ? 'bg-brand-olive/15 text-brand-olive' : 'bg-brand-indigo/10 text-brand-indigo',
              ].join(' ')}
            >
              {remaining === 0
                ? size === 1
                  ? '✔ Chosen'
                  : `✔ All ${size} chosen`
                : `${chosen} of ${size} chosen`}
            </span>
          </div>
          {size > 1 && (
            <div
              aria-hidden="true"
              className="mb-2 h-1.5 overflow-hidden rounded-full bg-brand-line"
            >
              <div
                className={`h-full rounded-full transition-all ${remaining === 0 ? 'bg-brand-olive' : 'bg-brand-indigo'}`}
                style={{ width: `${Math.round((chosen / size) * 100)}%` }}
              />
            </div>
          )}
          <p className="mb-3 text-[0.76rem] text-brand-ink-soft">
            {size === 1
              ? 'Tap a character to swap.'
              : 'Use + and − to choose. You can pick the same character more than once.'}
          </p>

          <div className="grid grid-cols-2 gap-2">
            {inAdminOrder(characters.options).map((opt) => {
              const qty = quantities[opt.id] ?? 0;
              const outOfStock = opt.stockQuantity === 0;
              // A one-character pack swaps the choice, so its cards stay tappable.
              const canAdd = !outOfStock && (size === 1 || (remaining > 0 && qty < opt.stockQuantity));
              const set = (n: number) => onQuantitiesChange(setCharacterQuantity(quantities, opt, n, size));

              return (
                <div
                  key={opt.id}
                  className={[
                    'flex items-center gap-2.5 rounded-[12px] border-2 p-2 transition-colors',
                    qty > 0
                      ? 'border-brand-sky-deep bg-brand-sky-deep/5'
                      : outOfStock
                        ? 'border-brand-line bg-brand-cream/30 opacity-50'
                        : 'border-brand-line bg-white',
                  ].join(' ')}
                >
                  <button
                    type="button"
                    disabled={!canAdd}
                    onClick={() => set(size === 1 ? 1 : qty + 1)}
                    aria-pressed={qty > 0}
                    aria-label={
                      outOfStock
                        ? `${opt.label}, out of stock`
                        : size === 1
                          ? `Choose ${opt.label}`
                          : `Add ${opt.label}${qty > 0 ? `, ${qty} chosen` : ''}`
                    }
                    className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[8px] bg-brand-cream/60 disabled:cursor-default"
                  >
                    {opt.imageUrl ? (
                      <img src={opt.imageUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-[1.4rem]">🎨</span>
                    )}
                    {qty > 0 && (
                      <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-sky-deep px-1 text-[0.68rem] font-bold text-white shadow">
                        {size === 1 ? '✔' : `×${qty}`}
                      </span>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-hidden="true"
                      disabled={!canAdd}
                      onClick={() => set(size === 1 ? 1 : qty + 1)}
                      className="block w-full truncate text-left text-[0.84rem] font-semibold text-brand-ink disabled:cursor-default"
                    >
                      {opt.label}
                    </button>
                    {outOfStock && <span className="block text-[0.7rem] font-semibold text-brand-berry">Out of stock</span>}

                    {size > 1 && !outOfStock && (
                      <div className="mt-1 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => set(qty - 1)}
                          disabled={qty === 0}
                          aria-label={`Remove one ${opt.label}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-brand-line text-[0.9rem] font-bold text-brand-ink hover:bg-brand-cream disabled:opacity-30"
                        >
                          −
                        </button>
                        <span className="w-4 text-center text-[0.86rem] font-bold text-brand-ink">{qty}</span>
                        <button
                          type="button"
                          onClick={() => set(qty + 1)}
                          disabled={!canAdd}
                          aria-label={`Add one ${opt.label}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-brand-line text-[0.9rem] font-bold text-brand-ink hover:bg-brand-cream disabled:opacity-30"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
