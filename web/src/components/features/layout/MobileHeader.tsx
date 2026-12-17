'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { SearchBar } from '@/components/features/search/SearchBar';
import { whatsappLink } from '@/lib/contact';
import type { ShopLink } from '@/config/shopLinks';

const iconProps = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

/** Closes a panel when the page changes, e.g. after tapping a link in it. */
function useCloseOnNavigate(close: () => void) {
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
}

/** Phone menu: a ☰ button that slides out the shop links and help links. */
export function MobileMenu({ shopLinks }: { shopLinks: ShopLink[] }) {
  const [open, setOpen] = useState(false);
  useCloseOnNavigate(() => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  const linkClass =
    'flex items-center justify-between rounded-[12px] px-3 py-3 text-[1rem] font-semibold text-brand-indigo hover:bg-brand-cream';

  return (
    <>
      <button
        type="button"
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10 min-[981px]:hidden"
      >
        <svg {...iconProps}>
          <path d="M4 7h16M4 12h16M4 17h10" />
        </svg>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 min-[981px]:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <button
            type="button"
            aria-label="Close menu"
            className="animate-hero-fade absolute inset-0 bg-brand-ink/50"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 flex w-[84%] max-w-[340px] flex-col overflow-y-auto bg-white p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-chewy text-[1.3rem] font-bold text-brand-indigo">Shop</span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-brand-line text-brand-ink"
              >
                ×
              </button>
            </div>
            <nav aria-label="Shop">
              {shopLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={linkClass}
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                  <span aria-hidden className="text-brand-ink-soft">
                    ›
                  </span>
                </Link>
              ))}
            </nav>
            <div className="my-3 h-px bg-brand-line" />
            <nav aria-label="Help" className="text-[0.95rem]">
              <Link href="/account/wishlist" className={linkClass} onClick={() => setOpen(false)}>
                Wishlist
              </Link>
              <Link href="/track-order" className={linkClass} onClick={() => setOpen(false)}>
                Track your order
              </Link>
              <Link href="/help" className={linkClass} onClick={() => setOpen(false)}>
                Help centre
              </Link>
            </nav>
            <a
              href={whatsappLink()}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-auto flex items-center justify-center gap-2 rounded-full bg-[#25d366] px-4 py-3 text-[0.95rem] font-bold text-white"
            >
              Chat with us on WhatsApp
            </a>
          </div>
        </div>
      )}
    </>
  );
}

/** Phone search: a magnifier button that opens the search box under the header. */
export function MobileSearch() {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useCloseOnNavigate(() => setOpen(false));

  useEffect(() => {
    if (open) panel.current?.querySelector('input')?.focus();
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-label={open ? 'Close search' : 'Search'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10 min-[981px]:hidden"
      >
        {open ? (
          <svg {...iconProps}>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        ) : (
          <svg {...iconProps}>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
        )}
      </button>
      {open && (
        <div
          ref={panel}
          className="absolute inset-x-0 top-full bg-brand-indigo px-3 pb-3 pt-1 shadow-[0_10px_20px_rgba(27,11,128,0.25)] min-[981px]:hidden"
        >
          <SearchBar />
        </div>
      )}
    </>
  );
}
