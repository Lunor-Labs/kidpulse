'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuthStore, isAdminRole } from '@/stores/authStore';
import { ADMIN_NAV_LINKS } from '@/config/nav';
import type { ShopLink } from '@/config/shopLinks';

/** Matches the path and, for links like /products?category=x, the category too. */
export function isNavLinkActive(href: string, pathname: string, category: string | null): boolean {
  if (href === '/admin') return pathname === '/admin';
  const [path, query] = href.split('?');
  if (query) return pathname === path && new URLSearchParams(query).get('category') === category;
  if (path === '/products') return pathname === '/products' && !category;
  return pathname === href || pathname.startsWith(href + '/');
}

export function PrimaryNav({ shopLinks }: { shopLinks: ShopLink[] }) {
  const pathname = usePathname();
  const category = useSearchParams().get('category');
  const user = useAuthStore((s) => s.user);
  const hydrated = useAuthStore((s) => s.hydrated);

  const links =
    hydrated && isAdminRole(user?.role)
      ? ADMIN_NAV_LINKS.filter(
          (l) => !l.dropdownOnly && (!l.superAdminOnly || user?.role === 'super_admin'),
        ).map((l) => ({ href: l.href, label: l.label }))
      : shopLinks;

  return (
    <nav
      aria-label="Primary"
      className="flex min-w-0 shrink items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {links.map((link) => {
        const active = isNavLinkActive(link.href, pathname, category);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? 'page' : undefined}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-[0.84rem] font-semibold transition-colors ${
              active
                ? 'bg-brand-gold text-brand-indigo'
                : 'text-white/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
