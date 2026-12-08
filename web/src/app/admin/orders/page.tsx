import { OrdersListClient } from './ListClient';

export const metadata = { title: 'Orders' };

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; paymentMethod?: string; needsTracking?: string }>;
}) {
  const { status, paymentMethod, needsTracking } = await searchParams;
  return (
    <OrdersListClient
      initialStatus={status ?? 'ALL'}
      initialPaymentMethod={paymentMethod ?? null}
      initialNeedsTracking={needsTracking === '1'}
    />
  );
}
