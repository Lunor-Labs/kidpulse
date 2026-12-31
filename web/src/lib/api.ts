import type {
  Category,
  HomeBanner,
  Product,
  ProductBanner,
  ProductListFilters,
  ProductSuggestion,
  ReviewList,
} from '@/types/catalog';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? process.env.API_URL ?? 'http://localhost:4000';

const BROWSER_API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export class ApiUnavailableError extends Error {}

async function apiGet<T>(path: string, revalidate: number = 60): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { next: { revalidate } });
  } catch {
    throw new ApiUnavailableError(`API unreachable: ${path}`);
  }
  if (!res.ok) throw new ApiUnavailableError(`API error ${res.status}: ${path}`);
  const json = (await res.json()) as { data: T };
  return json.data;
}

async function apiGetFresh<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { cache: 'no-store' });
  } catch {
    throw new ApiUnavailableError(`API unreachable: ${path}`);
  }
  if (!res.ok) throw new ApiUnavailableError(`API error ${res.status}: ${path}`);
  const json = (await res.json()) as { data: T };
  return json.data;
}

function buildProductListQuery(filters: ProductListFilters): string {
  const p = new URLSearchParams();
  filters.categories?.forEach((c) => p.append('category', c));
  if (filters.minPrice !== undefined) p.set('minPrice', String(filters.minPrice));
  if (filters.maxPrice !== undefined) p.set('maxPrice', String(filters.maxPrice));
  if (filters.minAge !== undefined) p.set('minAge', String(filters.minAge));
  if (filters.maxAge !== undefined) p.set('maxAge', String(filters.maxAge));
  if (filters.sort) p.set('sort', filters.sort);
  p.set('limit', String(filters.limit ?? 24));
  const qs = p.toString();
  return qs ? `?${qs}` : '';
}

export interface DeliverySettings {
  defaultShippingCost: number;
  freeShippingThreshold: number;
}

/** The free-delivery threshold checkout uses, if the API cannot say. */
const FALLBACK_DELIVERY: DeliverySettings = { defaultShippingCost: 350, freeShippingThreshold: 5000 };

/**
 * Delivery settings from admin Settings, for the free-delivery lines on every
 * page. Cached for 5 minutes like the header's categories, so pages stay cached.
 */
export async function getDeliverySettings(): Promise<DeliverySettings> {
  try {
    return await apiGet<DeliverySettings>('/api/v1/delivery', 300);
  } catch {
    return FALLBACK_DELIVERY;
  }
}

/**
 * The free-delivery line, worded for where it appears:
 * long "Free delivery on orders over Rs. 5,000", medium "Free delivery over Rs. 5,000",
 * short "Free over Rs. 5,000". A zero threshold means every order is free.
 */
export function freeDeliveryText(
  settings: DeliverySettings,
  style: 'long' | 'medium' | 'short' = 'long'
): string {
  const from = settings.freeShippingThreshold;
  if (from <= 0) return style === 'short' ? 'Free on every order' : 'Free delivery on every order';
  const amount = `Rs. ${from.toLocaleString('en-LK')}`;
  if (style === 'short') return `Free over ${amount}`;
  return style === 'medium' ? `Free delivery over ${amount}` : `Free delivery on orders over ${amount}`;
}

// ✅ all content fetches use no-store so admin changes appear immediately
/** Categories for the header on every page: cached for 5 minutes, unlike getCategories. */
export function getNavCategories(): Promise<Category[]> {
  return apiGet<Category[]>('/api/v1/categories', 300);
}

export function getCategories(): Promise<Category[]> {
  return apiGetFresh<Category[]>('/api/v1/categories');
}

export function getHomeBanners(): Promise<HomeBanner[]> {
  return apiGetFresh<HomeBanner[]>('/api/v1/banners');
}

export function getBestSellers(): Promise<Product[]> {
  return apiGetFresh<Product[]>('/api/v1/products?bestseller=true&limit=8');
}

export function getProducts(filters: ProductListFilters = {}): Promise<Product[]> {
  return apiGetFresh<Product[]>(`/api/v1/products${buildProductListQuery(filters)}`);
}

export function getProductBySlug(slug: string): Promise<Product> {
  return apiGetFresh<Product>(`/api/v1/products/${encodeURIComponent(slug)}`);
}

export function getRelatedProducts(categorySlug: string, excludeSlug: string): Promise<Product[]> {
  return apiGetFresh<Product[]>(
    `/api/v1/products?category=${encodeURIComponent(categorySlug)}&exclude=${encodeURIComponent(excludeSlug)}&limit=4`
  );
}

export function getProductReviews(slug: string): Promise<ReviewList> {
  return apiGetFresh<ReviewList>(`/api/v1/products/${encodeURIComponent(slug)}/reviews`);
}

export function searchProducts(q: string, limit: number = 8): Promise<ProductSuggestion[]> {
  return apiGetFresh<ProductSuggestion[]>(
    `/api/v1/products/search?q=${encodeURIComponent(q)}&limit=${limit}`
  );
}

export function getProductBanner(productId: string): Promise<ProductBanner | null> {
  return apiGetFresh<ProductBanner | null>(
    `/api/v1/product-banners?productId=${encodeURIComponent(productId)}`
  );
}

export function getGlobalProductBanner(): Promise<ProductBanner | null> {
  return apiGetFresh<ProductBanner | null>(
    `/api/v1/product-banners?productId=global`
  );
}

// ── Auth helpers ──────────────────────────────────────────────────────────────

async function authRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BROWSER_API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      (typeof body?.error === 'string' ? body.error : body?.error?.message)
      ?? body?.message
      ?? `Request failed (${res.status})`
    );
  }

  const body = (await res.json()) as { data: T };
  return body.data;
}

export interface LoginResult {
  token: string;
  role: string;
}

export interface RegisterResult {
  token: string;
}

export function apiLogin(email: string, password: string) {
  return authRequest<LoginResult>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function apiRegister(email: string, password: string, fullName: string) {
  return authRequest<RegisterResult>('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, fullName }),
  });
}

export function apiForgotPassword(email: string) {
  return authRequest<{ message: string }>('/api/v1/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function apiResetPassword(token: string, password: string) {
  return authRequest<{ message: string }>('/api/v1/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

export function apiChangePassword(currentPassword: string, newPassword: string, token: string) {
  return authRequest<{ message: string }>('/api/v1/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
    headers: { Authorization: `Bearer ${token}` },
  });
}