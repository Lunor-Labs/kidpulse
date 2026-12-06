'use client';

import { useEffect, useState } from 'react';
import type { CourierTracking } from '@/types/catalog';

type TrackingLoader = (orderNumber: string, token: string | null) => Promise<CourierTracking>;

/**
 * Loads the courier's live status for an order. Pass `enabled: false` until
 * the order has a tracking number. `trackingNumber` is a dependency so the
 * status reloads when an admin edits it.
 */
export function useCourierTracking(
  load: TrackingLoader,
  orderNumber: string,
  trackingNumber: string | null,
  token: string | null
) {
  const [tracking, setTracking] = useState<CourierTracking | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trackingNumber || !token) {
      setTracking(null);
      return;
    }
    let ignore = false;
    setLoading(true);
    setError(null);
    load(orderNumber, token)
      .then((data) => {
        if (!ignore) setTracking(data);
      })
      .catch((err: unknown) => {
        if (!ignore) setError(err instanceof Error ? err.message : 'Could not load tracking');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [load, orderNumber, trackingNumber, token]);

  return { tracking, loading, error };
}
