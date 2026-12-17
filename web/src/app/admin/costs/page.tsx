import { CostsClient, type CostsTab } from './CostsClient';

export const metadata = { title: 'Costs' };

const TABS: CostsTab[] = ['products', 'fees', 'courier', 'history'];

export default async function AdminCostsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  return (
    <CostsClient initialTab={TABS.includes(tab as CostsTab) ? (tab as CostsTab) : 'products'} />
  );
}
