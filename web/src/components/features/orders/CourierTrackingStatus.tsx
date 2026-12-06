import { cn } from '@/lib/utils';
import { DELIVERY_STEPS, deliveryStepIndex, koombiyoTrackingUrl } from '@/lib/courier';
import type { CourierTracking } from '@/types/catalog';

interface CourierTrackingStatusProps {
  trackingNumber: string;
  phone: string;
  tracking: CourierTracking | null;
  loading: boolean;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-LK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Koombiyo tracking number, live status (when available) and a link to Koombiyo's page. */
export function CourierTrackingStatus({
  trackingNumber,
  phone,
  tracking,
  loading,
}: CourierTrackingStatusProps) {
  const url = tracking?.trackingUrl ?? koombiyoTrackingUrl(trackingNumber, phone);
  const live = tracking?.liveState === 'OK' ? tracking.live : null;
  const step = live ? deliveryStepIndex(live.status) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <div className="text-[0.78rem] text-brand-ink-soft">Koombiyo tracking number</div>
          <div className="mt-0.5 font-mono text-[0.95rem] font-semibold text-brand-ink">
            {trackingNumber}
          </div>
        </div>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto rounded-full bg-brand-indigo px-4 py-2 text-[0.82rem] font-semibold text-white hover:bg-brand-indigo/90"
        >
          Track on Koombiyo →
        </a>
      </div>

      {loading && !tracking && (
        <div className="h-14 animate-pulse rounded-[10px] bg-brand-cream" aria-label="Loading delivery status" />
      )}

      {live && (
        <div className="rounded-[10px] bg-brand-cream px-4 py-3">
          <div className="text-[0.78rem] text-brand-ink-soft">Delivery status</div>
          <div className="text-[1rem] font-semibold text-brand-ink">{live.status}</div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-brand-ink-soft">
            {live.collectedAt && <span>Picked up {formatDate(live.collectedAt)}</span>}
            {live.destinationBranch && <span>Branch: {live.destinationBranch}</span>}
          </div>
          {step !== null && (
            <ol className="mt-3 grid grid-cols-4 gap-1.5">
              {DELIVERY_STEPS.map((label, i) => (
                <li key={label} className="text-[0.7rem] leading-tight text-brand-ink-soft">
                  <div
                    className={cn('mb-1 h-1.5 rounded-full', i <= step ? 'bg-brand-indigo' : 'bg-brand-line')}
                  />
                  <span className={cn(i === step && 'font-semibold text-brand-ink')}>{label}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {tracking?.liveState === 'NOT_FOUND' && (
        <p className="text-[0.82rem] text-brand-ink-soft">
          Koombiyo hasn&apos;t scanned this parcel yet. Status usually appears after pickup.
        </p>
      )}
    </div>
  );
}
