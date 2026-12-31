import { freeDeliveryText, getDeliverySettings } from '@/lib/api';

/** Slim free-delivery line for phones; on desktop it sits in the header's shop row. */
export async function AnnouncementBar() {
  const delivery = await getDeliverySettings();
  return (
    <div className="bg-brand-indigo-deep px-4 py-1.5 text-center text-[0.75rem] font-semibold text-white/85 min-[981px]:hidden">
      🚚 {freeDeliveryText(delivery)}
    </div>
  );
}
