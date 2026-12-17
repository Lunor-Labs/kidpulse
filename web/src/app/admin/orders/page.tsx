import { OrdersListClient } from './ListClient';

export const metadata = { title: 'Orders' };

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    paymentMethod?: string;
    needsTracking?: string;
    channel?: string;
  }>;
}) {
  const { status, paymentMethod, needsTracking, channel } = await searchParams;
  return (
    <OrdersListClient
      initialStatus={status ?? 'ALL'}
      initialPaymentMethod={paymentMethod ?? null}
      initialNeedsTracking={needsTracking === '1'}
      initialChannel={channel ?? ''}
    />
  );
}
