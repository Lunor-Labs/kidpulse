import { Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { CartButton } from '@/components/features/cart/CartButton';
import { SearchBar } from '@/components/features/search/SearchBar';
import { getShopLinks } from '@/config/shopLinks';
import { freeDeliveryText, getDeliverySettings } from '@/lib/api';
import { HeaderAccountMenu } from './HeaderAccountMenu';
import { MobileMenu, MobileSearch } from './MobileHeader';
import { PrimaryNav } from './PrimaryNav';
import { WishlistLink } from './WishlistLink';

export async function SiteHeader() {
  const [shopLinks, delivery] = await Promise.all([getShopLinks(), getDeliverySettings()]);

  return (
    <header className="sticky top-0 z-40 bg-brand-indigo shadow-[0_2px_16px] shadow-brand-indigo/18">
      {/* Main row: logo, search, wishlist, cart, account */}
      <div className="flex items-center gap-4 px-8 py-2.5 max-[980px]:gap-1 max-[980px]:px-3 max-[980px]:py-2">
        <MobileMenu shopLinks={shopLinks} />
        <Link href="/" aria-label="KidPulse home" className="flex shrink-0 items-center">
          <Image
            src="/images/logo.png"
            alt="KidPulse"
            width={180}
            height={60}
            priority
            className="h-[50px] w-auto max-[980px]:h-[40px]"
          />
        </Link>

        <div className="flex flex-1 justify-center max-[980px]:hidden">
          <div className="w-full max-w-[540px]">
            <SearchBar />
          </div>
        </div>
        <div className="flex-1 min-[981px]:hidden" />

        <div className="flex shrink-0 items-center gap-5 text-[0.9rem] font-semibold text-white max-[980px]:gap-1">
          <MobileSearch />
          <div className="max-[980px]:hidden">
            <WishlistLink />
          </div>
          <div className="flex items-center max-[980px]:h-10 max-[980px]:px-2">
            <CartButton />
          </div>
          <div className="flex items-center max-[980px]:h-10 [&>div]:flex">
            <HeaderAccountMenu />
          </div>
        </div>
      </div>

      {/* Shop row (desktop): collections on the left, delivery and help on the right */}
      <div className="flex items-center justify-between gap-6 border-t border-white/10 px-6 py-1.5 max-[980px]:hidden">
        <Suspense fallback={<div className="h-[30px]" />}>
          <PrimaryNav shopLinks={shopLinks} />
        </Suspense>
        <div className="flex shrink-0 items-center gap-4 whitespace-nowrap text-[0.78rem] text-white/70">
          <span>🚚 {freeDeliveryText(delivery, 'medium')}</span>
          <Link href="/track-order" className="transition-colors hover:text-white">
            Track order
          </Link>
          <Link href="/help" className="transition-colors hover:text-white">
            Help
          </Link>
        </div>
      </div>
    </header>
  );
}
