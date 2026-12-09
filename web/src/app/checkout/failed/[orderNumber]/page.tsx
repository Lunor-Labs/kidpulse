import { FailedClient } from './FailedClient';

export const metadata = { title: 'Payment failed' };

export default async function FailedPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ reason?: string }>;
}) {
  const { orderNumber } = await params;
  const { reason } = await searchParams;
  return <FailedClient orderNumber={orderNumber} reason={reason?.slice(0, 200) ?? null} />;
}
