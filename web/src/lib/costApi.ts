'use client';

import { apiClient } from './apiClient';
import { downloadCsv } from './adminApi';
import type { InsightsRangeKey } from '@/types/admin';
import type {
  CostHistoryItem,
  CostSettings,
  CourierChargeRow,
  Expense,
  ExpenseFilters,
  ExpenseInput,
  ExpensePage,
  MissingCosts,
  OrderCostDetail,
  OrderCostsUpdate,
  Paged,
  ProductCostChange,
  ProductCostRow,
  ProfitSummary,
} from '@/types/costs';

const BASE = '/api/v1/admin';

function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') search.set(k, String(v));
  }
  const s = search.toString();
  return s ? `?${s}` : '';
}

/** Costs, fees, profit and expenses. The API allows these to the super admin only. */
export const costApi = {
  settings: (token: string | null) => apiClient.get<CostSettings>(`${BASE}/costs/settings`, token),
  updateSettings: (body: Partial<CostSettings>, token: string | null) =>
    apiClient.put<CostSettings>(`${BASE}/costs/settings`, body, token),

  productCosts: (token: string | null) =>
    apiClient.get<ProductCostRow[]>(`${BASE}/costs/products`, token),
  updateProductCosts: (changes: ProductCostChange[], token: string | null) =>
    apiClient.put<{ changed: number }>(`${BASE}/costs/products`, { changes }, token),

  history: (
    query: { group?: string; parentId?: string; page: number; pageSize: number },
    token: string | null,
  ) => apiClient.get<Paged<CostHistoryItem>>(`${BASE}/costs/history${qs(query)}`, token),

  orderCosts: (orderNumber: string, token: string | null) =>
    apiClient.get<OrderCostDetail>(
      `${BASE}/costs/orders/${encodeURIComponent(orderNumber)}`,
      token,
    ),
  updateOrderCosts: (orderNumber: string, body: OrderCostsUpdate, token: string | null) =>
    apiClient.put<OrderCostDetail>(
      `${BASE}/costs/orders/${encodeURIComponent(orderNumber)}`,
      body,
      token,
    ),

  courierCharges: (query: { page: number; pageSize: number; q?: string }, token: string | null) =>
    apiClient.get<Paged<CourierChargeRow>>(`${BASE}/costs/courier${qs(query)}`, token),
  saveCourierCharges: (
    orders: Array<{ orderNumber: string; courierCost: number; paymentFee?: number }>,
    token: string | null,
  ) => apiClient.put<{ saved: number }>(`${BASE}/costs/courier`, { orders }, token),

  missing: (token: string | null) => apiClient.get<MissingCosts>(`${BASE}/costs/missing`, token),
  fillMissing: (token: string | null) =>
    apiClient.post<MissingCosts & { ordersFilled: number; linesFilled: number }>(
      `${BASE}/costs/fill-missing`,
      {},
      token,
    ),

  profit: (range: InsightsRangeKey, token: string | null) =>
    apiClient.get<ProfitSummary>(`${BASE}/profit${qs({ range })}`, token),

  expenses: (query: ExpenseFilters & { page: number; pageSize: number }, token: string | null) =>
    apiClient.get<ExpensePage>(`${BASE}/expenses${qs({ ...query })}`, token),
  createExpense: (body: ExpenseInput, token: string | null) =>
    apiClient.post<Expense>(`${BASE}/expenses`, body, token),
  updateExpense: (id: string, body: ExpenseInput, token: string | null) =>
    apiClient.put<Expense>(`${BASE}/expenses/${id}`, body, token),
  deleteExpense: (id: string, token: string | null) =>
    apiClient.delete<void>(`${BASE}/expenses/${id}`, token),
  expensesCsv: (filters: ExpenseFilters, token: string | null) =>
    downloadCsv(`${BASE}/expenses.csv${qs({ ...filters })}`, 'kidpulse-expenses.csv', token),
};
