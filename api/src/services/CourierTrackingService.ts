import { logger } from '../lib/logger';
import type { CourierTrackingDto, CourierLiveStatusDto } from '../types/dto';

/**
 * Live parcel status from Koombiyo Delivery.
 *
 * Koombiyo has no documented public API: this calls the same endpoint their
 * own tracking page (koombiyodelivery.lk/Track/track_id) uses. It may change
 * without notice, so every failure degrades to `liveState: 'UNAVAILABLE'`
 * and the caller still gets the plain tracking link.
 */
const KOOMBIYO_TRACK_API = 'https://koombiyodelivery.lk/api/track_order';
const KOOMBIYO_TRACK_PAGE = 'https://koombiyodelivery.lk/Track/track_id';
const REQUEST_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 15 * 60 * 1000;
const FAILURE_CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_CACHE_ENTRIES = 1_000;

interface KoombiyoResponse {
  status?: number | string;
  message?: string;
  tracking?: {
    collected_date?: string | null;
    destination_branch?: string | null;
    order_status?: string | null;
    weight?: string | null;
  } | null;
}

type LiveResult = Pick<CourierTrackingDto, 'liveState' | 'live' | 'checkedAt'>;

type FetchFn = typeof fetch;

export function koombiyoTrackingUrl(trackingNumber: string, phone: string): string {
  const params = new URLSearchParams({ id: trackingNumber.trim(), phone: phone.trim() });
  return `${KOOMBIYO_TRACK_PAGE}?${params.toString()}`;
}

function cleanText(v: string | null | undefined): string | null {
  const t = v?.trim();
  return t ? t : null;
}

/** Koombiyo returns Sri Lanka local time as "YYYY-MM-DD HH:mm:ss". */
function parseCollectedDate(v: string | null | undefined): string | null {
  const t = v?.trim();
  if (!t || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(t)) return null;
  const d = new Date(`${t.replace(' ', 'T')}+05:30`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function toLiveStatus(t: NonNullable<KoombiyoResponse['tracking']>): CourierLiveStatusDto {
  const weight = Number(t.weight);
  return {
    status: cleanText(t.order_status) ?? 'Pending',
    collectedAt: parseCollectedDate(t.collected_date),
    destinationBranch: cleanText(t.destination_branch),
    weightKg: Number.isFinite(weight) && weight > 0 ? weight : null,
  };
}

export class CourierTrackingService {
  private cache = new Map<string, { expiresAt: number; value: LiveResult }>();

  constructor(private fetchFn: FetchFn = (...args) => fetch(...args)) {}

  async track(trackingNumber: string, phone: string): Promise<CourierTrackingDto> {
    const waybill = trackingNumber.trim();
    const cleanPhone = phone.trim();
    const live = await this.getLive(waybill, cleanPhone);
    return {
      courier: 'KOOMBIYO',
      trackingNumber: waybill,
      trackingUrl: koombiyoTrackingUrl(waybill, cleanPhone),
      ...live,
    };
  }

  private async getLive(waybill: string, phone: string): Promise<LiveResult> {
    const key = `${waybill}|${phone}`;
    const now = Date.now();
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > now) return hit.value;

    const value = await this.fetchLive(waybill, phone);
    const ttl = value.liveState === 'UNAVAILABLE' ? FAILURE_CACHE_TTL_MS : CACHE_TTL_MS;
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.delete(key);
    this.cache.set(key, { expiresAt: now + ttl, value });
    return value;
  }

  private async fetchLive(waybill: string, phone: string): Promise<LiveResult> {
    const checkedAt = new Date().toISOString();
    const start = Date.now();
    logger.info({ waybill }, 'Fetching Koombiyo tracking status');
    try {
      const res = await this.fetchFn(KOOMBIYO_TRACK_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ waybill_id: waybill, phone }).toString(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (res.status === 404) {
        logger.info({ waybill, ms: Date.now() - start }, 'Koombiyo tracking not found');
        return { liveState: 'NOT_FOUND', live: null, checkedAt };
      }
      if (!res.ok) {
        logger.warn({ waybill, httpStatus: res.status }, 'Koombiyo tracking request failed');
        return { liveState: 'UNAVAILABLE', live: null, checkedAt };
      }

      const body = (await res.json()) as KoombiyoResponse;
      if (Number(body.status) === 404) {
        return { liveState: 'NOT_FOUND', live: null, checkedAt };
      }
      if (Number(body.status) !== 200 || !body.tracking) {
        logger.warn({ waybill, apiStatus: body.status }, 'Unexpected Koombiyo tracking response');
        return { liveState: 'UNAVAILABLE', live: null, checkedAt };
      }

      const live = toLiveStatus(body.tracking);
      logger.info({ waybill, status: live.status, ms: Date.now() - start }, 'Koombiyo tracking fetched');
      return { liveState: 'OK', live, checkedAt };
    } catch (error) {
      logger.warn({ waybill, error }, 'Koombiyo tracking unavailable');
      return { liveState: 'UNAVAILABLE', live: null, checkedAt };
    }
  }
}

/** Shared instance so the cache is shared by the customer and admin routes. */
export const courierTrackingService = new CourierTrackingService();
