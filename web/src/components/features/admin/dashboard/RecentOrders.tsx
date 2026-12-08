import Link from 'next/link';
import { cn } from '@/lib/utils';
import {
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  PAYMENT_METHOD_LABEL,
  formatLKR,
} from '@/lib/orderStatus';
import type { AdminOrderListItem } from '@/types/admin';

interface RecentOrdersProps {
  orders: AdminOrderListItem[];
}

function placedAt(iso: string): string {
  return new Date(iso).toLocaleString('en-LK', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function RecentOrders({ orders }: RecentOrdersProps) {
  if (orders.length === 0) {
    return <p className="text-[0.9rem] text-brand-ink-soft">No orders yet.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[0.86rem]">
        <thead>
          <tr className="border-b border-brand-line text-[0.72rem] uppercase tracking-widest text-brand-ink-soft">
            <th className="py-2 pr-3 font-semibold">Order</th>
            <th className="py-2 pr-3 font-semibold">Customer</th>
            <th className="py-2 pr-3 font-semibold">Placed</th>
            <th className="py-2 pr-3 font-semibold">Payment</th>
            <th className="py-2 pr-3 font-semibold">Status</th>
            <th className="py-2 text-right font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id} className="border-b border-brand-line/60 last:border-0">
              <td className="py-2.5 pr-3">
                <Link
                  href={`/admin/orders/${order.orderNumber}`}
                  className="font-semibold text-brand-indigo hover:underline"
                >
                  {order.orderNumber}
                </Link>
              </td>
              <td className="py-2.5 pr-3">
                <div className="text-brand-ink">{order.customerName}</div>
                <div className="text-[0.76rem] text-brand-ink-soft">{order.district}</div>
              </td>
              <td className="py-2.5 pr-3 text-brand-ink-soft">{placedAt(order.createdAt)}</td>
              <td className="py-2.5 pr-3 text-brand-ink-soft">
                {PAYMENT_METHOD_LABEL[order.paymentMethod] ?? order.paymentMethod}
              </td>
              <td className="py-2.5 pr-3">
                <span
                  className={cn(
                    'inline-block rounded-full px-2 py-[1px] text-[0.72rem] font-semibold',
                    ORDER_STATUS_TONE[order.status] ?? 'bg-brand-cream text-brand-ink-soft'
                  )}
                >
                  {ORDER_STATUS_LABEL[order.status] ?? order.status}
                </span>
              </td>
              <td className="py-2.5 text-right font-semibold text-brand-ink">{formatLKR(order.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
