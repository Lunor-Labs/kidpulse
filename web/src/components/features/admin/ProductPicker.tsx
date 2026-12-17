'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { formatLKR } from '@/lib/orderStatus';
import { cn } from '@/lib/utils';
import type { AdminProduct } from '@/types/admin';

interface ProductPickerProps {
  products: AdminProduct[];
  value: string;
  onChange: (productId: string) => void;
}

/** Searchable product chooser for staff orders: shop products first, then hidden ones. */
export function ProductPicker({ products, value, onChange }: ProductPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const selected = products.find((p) => p.id === value) ?? null;

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = q
      ? products.filter(
          (p) => p.name.toLowerCase().includes(q) || p.category.name.toLowerCase().includes(q),
        )
      : products;
    return [
      { label: 'In the shop', items: matches.filter((p) => p.isActive) },
      { label: 'Hidden from shop', items: matches.filter((p) => !p.isActive) },
    ].filter((g) => g.items.length > 0);
  }, [products, query]);

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const openPicker = () => {
    setQuery('');
    const at = products.filter((p) => p.isActive).concat(products.filter((p) => !p.isActive));
    setActive(
      Math.max(
        0,
        at.findIndex((p) => p.id === value),
      ),
    );
    setOpen(true);
    requestAnimationFrame(() => searchRef.current?.focus());
  };

  const choose = (product: AdminProduct) => {
    onChange(product.id);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(flat.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (flat[active]) choose(flat[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  let index = -1;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? setOpen(false) : openPicker())}
        className={cn(
          'flex w-full items-center gap-2 rounded-[10px] border bg-white px-3 py-2 text-left text-[0.88rem] transition',
          open
            ? 'border-brand-indigo ring-2 ring-brand-indigo/15'
            : 'border-brand-line hover:border-brand-indigo/40',
        )}
      >
        {selected ? (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="truncate font-semibold text-brand-ink">{selected.name}</span>
            {!selected.isActive && <HiddenChip />}
          </span>
        ) : (
          <span className="flex-1 text-brand-ink-soft">Choose a product…</span>
        )}
        <svg
          viewBox="0 0 20 20"
          aria-hidden
          className={cn('h-4 w-4 shrink-0 text-brand-ink-soft transition', open && 'rotate-180')}
        >
          <path
            d="M5 8l5 5 5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 min-w-[280px] sm:min-w-[420px] overflow-hidden rounded-[16px] border border-brand-line bg-white shadow-[0_18px_40px_-12px_rgba(27,11,128,0.28)]">
          <div className="border-b border-brand-line p-2">
            <div className="flex items-center gap-2 rounded-[10px] bg-brand-cream/50 px-3">
              <svg viewBox="0 0 20 20" aria-hidden className="h-4 w-4 shrink-0 text-brand-ink-soft">
                <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
                <path
                  d="M13.5 13.5L17 17"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
                placeholder="Search products"
                aria-label="Search products"
                className="w-full bg-transparent py-2 text-[0.9rem] text-brand-ink outline-none placeholder:text-brand-ink-soft"
              />
            </div>
          </div>

          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            className="max-h-[320px] overflow-y-auto p-1.5"
          >
            {groups.length === 0 && (
              <li className="px-3 py-6 text-center text-[0.85rem] text-brand-ink-soft">
                No products match “{query}”
              </li>
            )}
            {groups.map((group) => (
              <li key={group.label} role="presentation">
                <div className="px-3 pb-1 pt-2.5 text-[0.68rem] font-bold uppercase tracking-[0.08em] text-brand-ink-soft">
                  {group.label}
                </div>
                <ul role="presentation">
                  {group.items.map((p) => {
                    index += 1;
                    const i = index;
                    const isSelected = p.id === value;
                    return (
                      <li
                        key={p.id}
                        role="option"
                        aria-selected={isSelected}
                        data-index={i}
                        onMouseEnter={() => setActive(i)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => choose(p)}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5',
                          i === active && 'bg-brand-indigo/[0.06]',
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span
                              className={cn(
                                'truncate text-[0.9rem] text-brand-ink',
                                isSelected ? 'font-bold' : 'font-semibold',
                              )}
                            >
                              {p.name}
                            </span>
                            {!p.isActive && <HiddenChip />}
                          </span>
                          <span className="block truncate text-[0.74rem] text-brand-ink-soft">
                            {p.category.name}
                          </span>
                        </span>
                        <span className="shrink-0 text-[0.84rem] font-semibold text-brand-ink">
                          {formatLKR(p.price)}
                        </span>
                        <span className="w-4 shrink-0 text-brand-indigo">
                          {isSelected && (
                            <svg viewBox="0 0 20 20" aria-hidden className="h-4 w-4">
                              <path
                                d="M4.5 10.5l3.5 3.5 7.5-8"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function HiddenChip() {
  return (
    <span className="shrink-0 rounded-full bg-brand-gold/20 px-2 py-[1px] text-[0.66rem] font-bold text-[#8a6400]">
      Hidden
    </span>
  );
}
