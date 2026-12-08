import { ProductsListClient } from './ListClient';

export const metadata = { title: 'Products' };

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ stock?: string }>;
}) {
  const { stock } = await searchParams;
  return <ProductsListClient lowStockOnly={stock === 'low'} />;
}
