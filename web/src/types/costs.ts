import type { InsightsRangeKey } from './admin';

/** Fee settings copied onto each new order. Super admin only. */
export interface CostSettings {
  payhereFeePercent: number;
  codFee: number;
  courierCost: number;
  packagingCost: number;
  giftCardCost: number;
}

export type CostTargetType = 'PRODUCT' | 'VARIANT' | 'PACK';

export interface ProductCostRow {
  productId: string;
  name: string;
  categoryName: string;
  isActive: boolean;
  price: number;
  costPrice: number | null;
  packagingCost: number | null;
  options: Array<{
    type: 'VARIANT' | 'PACK';
    id: string;
    label: string;
    price: number;
    costPrice: number | null;
    packagingCost: number | null;
    isActive: boolean;
  }>;
}

export type ProductCostField = 'costPrice' | 'packagingCost';

export interface ProductCostChange {
  type: CostTargetType;
  id: string;
  field: ProductCostField;
  value: number | null;
}

export interface CostHistoryItem {
  id: string;
  entityType: string;
  parentId: string | null;
  field: string;
  label: string;
  oldValue: string | null;
  newValue: string | null;
  actorEmail: string | null;
  createdAt: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface OrderProfit {
  revenue: number;
  itemCost: number;
  addOnCost: number;
  /** Each product's own packaging. */
  itemPackaging: number;
  /** Parcel packaging, once per order. */
  packagingCost: number;
  courierCost: number;
  paymentFee: number;
  totalCost: number;
  profit: number;
  missingCost: boolean;
}

export interface OrderCostDetail {
  orderNumber: string;
  status: string;
  paymentMethod: string;
  recorded: boolean;
  lines: Array<{
    id: string;
    name: string;
    quantity: number;
    lineTotal: number;
    revenue: number;
    unitCost: number | null;
    unitPackaging: number;
    addOnCost: number;
    cost: number | null;
    profit: number | null;
  }>;
  packagingCost: number;
  courierCost: number;
  courierCostActual: boolean;
  paymentFee: number;
  paymentFeeActual: boolean;
  isPickup: boolean;
  profit: OrderProfit;
  history: CostHistoryItem[];
}

export interface OrderCostsUpdate {
  items?: Array<{
    id: string;
    unitCost: number | null;
    addOnCost?: number;
    unitPackaging?: number;
  }>;
  packagingCost?: number;
  courierCost?: number;
  courierCostActual?: boolean;
  paymentFee?: number;
  paymentFeeActual?: boolean;
}

export interface CourierChargeRow {
  orderNumber: string;
  createdAt: string;
  status: string;
  customerName: string;
  city: string;
  paymentMethod: string;
  total: number;
  courierCost: number;
  courierCostActual: boolean;
  paymentFee: number;
  paymentFeeActual: boolean;
}

export interface MissingCosts {
  ordersNotRecorded: number;
  linesMissingCost: number;
}

export interface ProfitSummary {
  range: { key: InsightsRangeKey; from: string; to: string; bucket: 'day' | 'week' | 'month' };
  orders: number;
  revenue: number;
  costs: {
    items: number;
    addOns: number;
    productPackaging: number;
    packaging: number;
    courier: number;
    paymentFees: number;
    total: number;
  };
  orderProfit: number;
  expenses: number;
  expensesByCategory: Array<{ category: string; amount: number }>;
  netProfit: number;
  netMargin: number | null;
  orderMargin: number | null;
  estimatedOrders: number;
  missingCostOrders: number;
  notRecordedOrders: number;
  productsMissingCost: { count: number; names: string[] };
  series: Array<{
    key: string;
    revenue: number;
    orderProfit: number;
    expenses: number;
    netProfit: number;
  }>;
}

export const EXPENSE_CATEGORIES = [
  'ADS',
  'SALARIES',
  'RENT',
  'UTILITIES',
  'SOFTWARE',
  'EQUIPMENT',
  'OTHER',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  ADS: 'Ads & marketing',
  SALARIES: 'Salaries & wages',
  RENT: 'Rent',
  UTILITIES: 'Electricity, water, phone & internet',
  SOFTWARE: 'Website & software',
  EQUIPMENT: 'Equipment & tools',
  OTHER: 'Other',
};

export interface Expense {
  id: string;
  spentOn: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseInput {
  spentOn: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
}

export interface ExpenseFilters {
  q?: string;
  category?: string;
  from?: string;
  to?: string;
}

export interface ExpensePage extends Paged<Expense> {
  totalAmount: number;
}
