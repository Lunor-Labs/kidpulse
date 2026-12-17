import { getNavCategories } from '@/lib/api';

export interface ShopLink {
  label: string;
  href: string;
}

export const RETURN_GIFTS_HREF = '/products/kidpulse-special-return-gifts';

/** Shop links for the header: all products, each collection with stock, and return gifts. */
export async function getShopLinks(): Promise<ShopLink[]> {
  let categories: Awaited<ReturnType<typeof getNavCategories>> = [];
  try {
    categories = await getNavCategories();
  } catch {
    // Header still shows Shop all and Return gifts if the API is down.
  }
  return [
    { label: 'Shop all', href: '/products' },
    ...categories
      .filter((c) => c.productCount > 0)
      .slice(0, 5)
      .map((c) => ({ label: c.name, href: `/products?category=${c.slug}` })),
    { label: 'Return gifts', href: RETURN_GIFTS_HREF },
  ];
}
