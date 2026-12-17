import type { Prisma } from '@prisma/client';
import { AppError } from '../lib/AppError';
import {
  type CostSettings,
  lineAddOnCost,
  orderCostSnapshot,
  orderProfit,
  lineProfits,
  resolveUnitCost,
  resolveUnitPackaging,
  round2,
} from '../lib/costs';
import { prisma } from '../lib/prisma';
import type { AuthUser } from '../types/express';
import type {
  CostSettingsInput,
  CourierChargesInput,
  OrderCostsInput,
  ProductCostsInput,
} from '../types/adminSchemas';

type Db = Prisma.TransactionClient | typeof prisma;

/** Never counted as sales, so they carry no profit either. */
export const NON_SALE_STATUSES = ['CANCELLED', 'FAILED'];
/** The address manual pickup orders are saved with (AdminManualOrderService). */
export const PICKUP_LINE = 'Collected in person';

const num = (v: Prisma.Decimal | number | null | undefined): number | null =>
  v === null || v === undefined ? null : Number(v);
const money = (v: number | null) => (v === null ? null : v.toFixed(2));

export interface CostChangeEntry {
  entityType: 'PRODUCT' | 'VARIANT' | 'PACK' | 'SETTINGS' | 'ORDER' | 'ORDER_ITEM' | 'EXPENSE';
  entityId: string;
  parentId?: string | null;
  field: string;
  label: string;
  oldValue: string | null;
  newValue: string | null;
}

export async function logCostChanges(db: Db, actor: AuthUser, entries: CostChangeEntry[]) {
  if (entries.length === 0) return;
  await db.costChange.createMany({
    data: entries.map((e) => ({
      ...e,
      parentId: e.parentId ?? null,
      actorId: actor.id,
      actorEmail: actor.email,
    })),
  });
}

/** Current cost settings; zeros until they are set. */
export async function loadCostSettings(db: Db = prisma): Promise<CostSettings> {
  const row = await db.adminSettings.findUnique({
    where: { id: 'singleton' },
    select: {
      payhereFeePercent: true,
      codFee: true,
      courierCost: true,
      packagingCost: true,
      giftCardCost: true,
    },
  });
  return {
    payhereFeePercent: Number(row?.payhereFeePercent ?? 0),
    codFee: Number(row?.codFee ?? 0),
    courierCost: Number(row?.courierCost ?? 0),
    packagingCost: Number(row?.packagingCost ?? 0),
    giftCardCost: Number(row?.giftCardCost ?? 0),
  };
}

const SETTING_LABELS: Record<keyof CostSettings, string> = {
  payhereFeePercent: 'PayHere fee (%)',
  codFee: 'Default COD fee',
  courierCost: 'Default courier charge',
  packagingCost: 'Packaging per order',
  giftCardCost: 'Thank-you card (each)',
};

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
  profit: ReturnType<typeof orderProfit>;
  history: CostHistoryItem[];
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

const HISTORY_GROUPS: Record<string, string[]> = {
  products: ['PRODUCT', 'VARIANT', 'PACK'],
  settings: ['SETTINGS'],
  orders: ['ORDER', 'ORDER_ITEM'],
  expenses: ['EXPENSE'],
};

function toHistory(row: {
  id: string;
  entityType: string;
  parentId: string | null;
  field: string;
  label: string;
  oldValue: string | null;
  newValue: string | null;
  actorEmail: string | null;
  createdAt: Date;
}): CostHistoryItem {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

export class CostService {
  // ---------- Settings ----------

  getSettings() {
    return loadCostSettings();
  }

  async updateSettings(actor: AuthUser, input: CostSettingsInput): Promise<CostSettings> {
    return prisma.$transaction(async (tx) => {
      const before = await loadCostSettings(tx);
      const after: CostSettings = { ...before, ...input };
      await tx.adminSettings.upsert({
        where: { id: 'singleton' },
        update: after,
        create: { id: 'singleton', ...after },
      });
      const keys = Object.keys(SETTING_LABELS) as Array<keyof CostSettings>;
      await logCostChanges(
        tx,
        actor,
        keys
          .filter((k) => before[k] !== after[k])
          .map((k) => ({
            entityType: 'SETTINGS',
            entityId: 'singleton',
            field: k,
            label: SETTING_LABELS[k],
            oldValue: String(before[k]),
            newValue: String(after[k]),
          })),
      );
      return after;
    });
  }

  // ---------- Product costs ----------

  async listProductCosts(): Promise<ProductCostRow[]> {
    const products = await prisma.product.findMany({
      where: { deletedAt: null },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        isActive: true,
        price: true,
        costPrice: true,
        packagingCost: true,
        category: { select: { name: true } },
        variants: {
          where: { deletedAt: null },
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            label: true,
            price: true,
            costPrice: true,
            packagingCost: true,
            isActive: true,
          },
        },
        hasMultiStageVariants: true,
        variantStages: {
          where: { stageOrder: 0 },
          select: {
            options: {
              orderBy: { sortOrder: 'asc' },
              select: {
                id: true,
                label: true,
                priceOverride: true,
                costPrice: true,
                packagingCost: true,
                isActive: true,
              },
            },
          },
        },
      },
    });
    return products.map((p) => ({
      productId: p.id,
      name: p.name,
      categoryName: p.category.name,
      isActive: p.isActive,
      price: Number(p.price),
      costPrice: num(p.costPrice),
      packagingCost: num(p.packagingCost),
      options: [
        ...p.variants.map((v) => ({
          type: 'VARIANT' as const,
          id: v.id,
          label: v.label,
          price: Number(v.price),
          costPrice: num(v.costPrice),
          packagingCost: num(v.packagingCost),
          isActive: v.isActive,
        })),
        ...(p.hasMultiStageVariants
          ? p.variantStages.flatMap((s) =>
              s.options.map((o) => ({
                type: 'PACK' as const,
                id: o.id,
                label: o.label,
                price: num(o.priceOverride) ?? Number(p.price),
                costPrice: num(o.costPrice),
                packagingCost: num(o.packagingCost),
                isActive: o.isActive,
              })),
            )
          : []),
      ],
    }));
  }

  async updateProductCosts(actor: AuthUser, input: ProductCostsInput): Promise<number> {
    const FIELD_LABEL = { costPrice: 'cost', packagingCost: 'packaging' } as const;
    return prisma.$transaction(async (tx) => {
      const entries: CostChangeEntry[] = [];
      for (const change of input.changes) {
        const field = change.field;
        const value = change.value === null ? null : round2(change.value);
        let current: { old: number | null; label: string; productId: string };
        if (change.type === 'PRODUCT') {
          const row = await tx.product.findFirst({
            where: { id: change.id, deletedAt: null },
            select: { id: true, name: true, costPrice: true, packagingCost: true },
          });
          if (!row) throw new AppError('Product not found', 404);
          current = { old: num(row[field]), label: row.name, productId: row.id };
          if (current.old === value) continue;
          await tx.product.update({ where: { id: row.id }, data: { [field]: value } });
        } else if (change.type === 'VARIANT') {
          const row = await tx.productVariant.findFirst({
            where: { id: change.id, deletedAt: null },
            select: {
              id: true,
              label: true,
              costPrice: true,
              packagingCost: true,
              product: { select: { id: true, name: true } },
            },
          });
          if (!row) throw new AppError('Option not found', 404);
          current = {
            old: num(row[field]),
            label: `${row.product.name} — ${row.label}`,
            productId: row.product.id,
          };
          if (current.old === value) continue;
          await tx.productVariant.update({ where: { id: row.id }, data: { [field]: value } });
        } else {
          const row = await tx.variantStageOption.findFirst({
            where: { id: change.id, stage: { stageOrder: 0 } },
            select: {
              id: true,
              label: true,
              costPrice: true,
              packagingCost: true,
              stage: { select: { product: { select: { id: true, name: true } } } },
            },
          });
          if (!row) throw new AppError('Pack not found', 404);
          current = {
            old: num(row[field]),
            label: `${row.stage.product.name} — ${row.label}`,
            productId: row.stage.product.id,
          };
          if (current.old === value) continue;
          await tx.variantStageOption.update({ where: { id: row.id }, data: { [field]: value } });
        }
        entries.push({
          entityType: change.type,
          entityId: change.id,
          parentId: current.productId,
          field,
          label: `${current.label} (${FIELD_LABEL[field]})`,
          oldValue: money(current.old),
          newValue: money(value),
        });
      }
      await logCostChanges(tx, actor, entries);
      return entries.length;
    });
  }

  // ---------- History ----------

  async history(query: { group?: string; parentId?: string; page: number; pageSize: number }) {
    const types = query.group ? HISTORY_GROUPS[query.group] : undefined;
    const where: Prisma.CostChangeWhereInput = {
      ...(types && { entityType: { in: types } }),
      ...(query.parentId && { parentId: query.parentId }),
    };
    const [total, rows] = await Promise.all([
      prisma.costChange.count({ where }),
      prisma.costChange.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    return { items: rows.map(toHistory), total, page: query.page, pageSize: query.pageSize };
  }

  // ---------- One order ----------

  private findOrderForCosts(orderNumber: string, db: Db = prisma) {
    return db.order.findUnique({
      where: { orderNumber },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentMethod: true,
        subtotal: true,
        discountAmount: true,
        total: true,
        shipAddressLine1: true,
        costsRecordedAt: true,
        packagingCost: true,
        courierCost: true,
        courierCostActual: true,
        paymentFee: true,
        paymentFeeActual: true,
        items: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            productId: true,
            name: true,
            quantity: true,
            lineTotal: true,
            unitCost: true,
            addOnCost: true,
            unitPackaging: true,
          },
        },
      },
    });
  }

  async orderCosts(orderNumber: string): Promise<OrderCostDetail> {
    const order = await this.findOrderForCosts(orderNumber);
    if (!order) throw new AppError('Order not found', 404);
    const profitInput = {
      subtotal: Number(order.subtotal),
      discountAmount: Number(order.discountAmount),
      total: Number(order.total),
      packagingCost: Number(order.packagingCost),
      courierCost: Number(order.courierCost),
      paymentFee: Number(order.paymentFee),
      items: order.items.map((l) => ({
        productId: l.productId,
        lineTotal: Number(l.lineTotal),
        quantity: l.quantity,
        unitCost: num(l.unitCost),
        addOnCost: Number(l.addOnCost),
        unitPackaging: Number(l.unitPackaging),
      })),
    };
    const perLine = lineProfits(profitInput);
    const history = await prisma.costChange.findMany({
      where: { entityType: { in: HISTORY_GROUPS.orders }, parentId: order.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return {
      orderNumber: order.orderNumber,
      status: order.status,
      paymentMethod: order.paymentMethod,
      recorded: order.costsRecordedAt !== null,
      lines: order.items.map((l, i) => ({
        id: l.id,
        name: l.name,
        quantity: l.quantity,
        lineTotal: Number(l.lineTotal),
        revenue: perLine[i].revenue,
        unitCost: num(l.unitCost),
        unitPackaging: Number(l.unitPackaging),
        addOnCost: Number(l.addOnCost),
        cost: perLine[i].cost,
        profit: perLine[i].profit,
      })),
      packagingCost: profitInput.packagingCost,
      courierCost: profitInput.courierCost,
      courierCostActual: order.courierCostActual,
      paymentFee: profitInput.paymentFee,
      paymentFeeActual: order.paymentFeeActual,
      isPickup: order.shipAddressLine1 === PICKUP_LINE,
      profit: orderProfit(profitInput),
      history: history.map(toHistory),
    };
  }

  async updateOrderCosts(actor: AuthUser, orderNumber: string, input: OrderCostsInput) {
    await prisma.$transaction(async (tx) => {
      const order = await this.findOrderForCosts(orderNumber, tx);
      if (!order) throw new AppError('Order not found', 404);
      const entries: CostChangeEntry[] = [];
      const orderEntry = (field: string, label: string, oldValue: string, newValue: string) =>
        entries.push({
          entityType: 'ORDER',
          entityId: order.id,
          parentId: order.id,
          field,
          label: `${order.orderNumber} — ${label}`,
          oldValue,
          newValue,
        });

      for (const change of input.items ?? []) {
        const line = order.items.find((l) => l.id === change.id);
        if (!line) throw new AppError('Order line not found', 404);
        const unitCost = change.unitCost === null ? null : round2(change.unitCost);
        if (num(line.unitCost) !== unitCost) {
          await tx.orderItem.update({ where: { id: line.id }, data: { unitCost } });
          entries.push({
            entityType: 'ORDER_ITEM',
            entityId: line.id,
            parentId: order.id,
            field: 'unitCost',
            label: `${order.orderNumber} — ${line.name}`,
            oldValue: money(num(line.unitCost)),
            newValue: money(unitCost),
          });
        }
        if (
          change.unitPackaging !== undefined &&
          round2(change.unitPackaging) !== Number(line.unitPackaging)
        ) {
          await tx.orderItem.update({
            where: { id: line.id },
            data: { unitPackaging: round2(change.unitPackaging) },
          });
          entries.push({
            entityType: 'ORDER_ITEM',
            entityId: line.id,
            parentId: order.id,
            field: 'unitPackaging',
            label: `${order.orderNumber} — ${line.name} (packaging)`,
            oldValue: Number(line.unitPackaging).toFixed(2),
            newValue: round2(change.unitPackaging).toFixed(2),
          });
        }
        if (change.addOnCost !== undefined && round2(change.addOnCost) !== Number(line.addOnCost)) {
          await tx.orderItem.update({
            where: { id: line.id },
            data: { addOnCost: round2(change.addOnCost) },
          });
          entries.push({
            entityType: 'ORDER_ITEM',
            entityId: line.id,
            parentId: order.id,
            field: 'addOnCost',
            label: `${order.orderNumber} — ${line.name} (extras)`,
            oldValue: Number(line.addOnCost).toFixed(2),
            newValue: round2(change.addOnCost).toFixed(2),
          });
        }
      }

      const data: Prisma.OrderUpdateInput = {};
      const fields = [
        ['packagingCost', 'Packaging'],
        ['courierCost', 'Courier charge'],
        ['paymentFee', order.paymentMethod === 'COD' ? 'COD fee' : 'Payment fee'],
      ] as const;
      for (const [field, label] of fields) {
        const next = input[field];
        if (next === undefined || round2(next) === Number(order[field])) continue;
        data[field] = round2(next);
        orderEntry(field, label, Number(order[field]).toFixed(2), round2(next).toFixed(2));
      }
      const flags = [
        ['courierCostActual', 'Courier charge'],
        ['paymentFeeActual', order.paymentMethod === 'COD' ? 'COD fee' : 'Payment fee'],
      ] as const;
      for (const [field, label] of flags) {
        const next = input[field];
        if (next === undefined || next === order[field]) continue;
        data[field] = next;
        orderEntry(field, label, order[field] ? 'actual' : 'estimated', next ? 'actual' : 'estimated');
      }
      if (Object.keys(data).length > 0 || entries.length > 0) {
        data.costsRecordedAt = order.costsRecordedAt ?? new Date();
        await tx.order.update({ where: { id: order.id }, data });
      }
      await logCostChanges(tx, actor, entries);
    });
    return this.orderCosts(orderNumber);
  }

  // ---------- Courier charges ----------

  /** Orders whose courier charge or COD fee is still an estimate, oldest first. */
  async pendingCourierCharges(query: { page: number; pageSize: number; q?: string }) {
    const where: Prisma.OrderWhereInput = {
      status: { notIn: NON_SALE_STATUSES },
      costsRecordedAt: { not: null },
      OR: [{ courierCostActual: false }, { paymentFeeActual: false }],
      ...(query.q && { orderNumber: { contains: query.q.trim().toUpperCase() } }),
    };
    const [total, rows] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: {
          orderNumber: true,
          createdAt: true,
          status: true,
          shipFullName: true,
          shipCity: true,
          paymentMethod: true,
          total: true,
          courierCost: true,
          courierCostActual: true,
          paymentFee: true,
          paymentFeeActual: true,
        },
      }),
    ]);
    const items: CourierChargeRow[] = rows.map((r) => ({
      orderNumber: r.orderNumber,
      createdAt: r.createdAt.toISOString(),
      status: r.status,
      customerName: r.shipFullName,
      city: r.shipCity,
      paymentMethod: r.paymentMethod,
      total: Number(r.total),
      courierCost: Number(r.courierCost),
      courierCostActual: r.courierCostActual,
      paymentFee: Number(r.paymentFee),
      paymentFeeActual: r.paymentFeeActual,
    }));
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  /** Saves actual courier charges (and COD fees) from a courier statement. */
  async saveCourierCharges(actor: AuthUser, input: CourierChargesInput): Promise<number> {
    let saved = 0;
    for (const row of input.orders) {
      await this.updateOrderCosts(actor, row.orderNumber, {
        courierCost: row.courierCost,
        courierCostActual: true,
        ...(row.paymentFee !== undefined && { paymentFee: row.paymentFee, paymentFeeActual: true }),
      });
      saved += 1;
    }
    return saved;
  }

  // ---------- Filling in missing costs ----------

  async missingSummary() {
    const [ordersNotRecorded, linesMissingCost] = await Promise.all([
      prisma.order.count({ where: { costsRecordedAt: null, status: { notIn: NON_SALE_STATUSES } } }),
      prisma.orderItem.count({
        where: { unitCost: null, order: { status: { notIn: NON_SALE_STATUSES } } },
      }),
    ]);
    return { ordersNotRecorded, linesMissingCost };
  }

  /**
   * Fills what is missing from today's costs: fees on orders placed before costs were
   * kept (marked estimated), and item costs on lines that had none. Never overwrites.
   */
  async fillMissing(actor: AuthUser, now = new Date()) {
    const settings = await loadCostSettings();
    const orders = await prisma.order.findMany({
      where: {
        status: { notIn: NON_SALE_STATUSES },
        OR: [{ costsRecordedAt: null }, { items: { some: { unitCost: null } } }],
      },
      select: {
        id: true,
        paymentMethod: true,
        total: true,
        shipAddressLine1: true,
        costsRecordedAt: true,
        items: {
          select: {
            id: true,
            quantity: true,
            unitCost: true,
            unitPackaging: true,
            giftCard: true,
            stageOptionIds: true,
            product: { select: { costPrice: true, packagingCost: true } },
            variant: { select: { costPrice: true, packagingCost: true } },
          },
        },
      },
    });
    const packIds = [...new Set(orders.flatMap((o) => o.items.flatMap((l) => l.stageOptionIds)))];
    const packs = await prisma.variantStageOption.findMany({
      where: { id: { in: packIds }, stage: { stageOrder: 0 } },
      select: { id: true, costPrice: true, packagingCost: true },
    });
    const packCost = new Map(packs.map((p) => [p.id, num(p.costPrice)]));
    const packPackaging = new Map(packs.map((p) => [p.id, num(p.packagingCost)]));

    let ordersFilled = 0;
    let linesFilled = 0;
    await prisma.$transaction(
      async (tx) => {
        for (const order of orders) {
          if (order.costsRecordedAt === null) {
            const snap = orderCostSnapshot(
              {
                paymentMethod: order.paymentMethod,
                total: Number(order.total),
                isPickup: order.shipAddressLine1 === PICKUP_LINE,
              },
              settings,
              now,
            );
            // Worked out today, not recorded at the time: always an estimate.
            await tx.order.update({
              where: { id: order.id },
              data: { ...snap, paymentFeeActual: false, courierCostActual: snap.courierCost === 0 },
            });
            ordersFilled += 1;
          }
          for (const line of order.items) {
            const pack = line.stageOptionIds.map((id) => packCost.get(id)).find((c) => c != null);
            const unitCost =
              line.unitCost === null
                ? resolveUnitCost({
                    pack,
                    variant: num(line.variant?.costPrice),
                    product: num(line.product.costPrice),
                  })
                : null;
            const addOn =
              order.costsRecordedAt === null
                ? lineAddOnCost(Boolean(line.giftCard), line.quantity, settings)
                : null;
            // Packaging is filled with the cost, never over one already there.
            const unitPackaging =
              (order.costsRecordedAt === null || unitCost !== null) && Number(line.unitPackaging) === 0
                ? resolveUnitPackaging({
                    pack: line.stageOptionIds.map((id) => packPackaging.get(id)).find((c) => c != null),
                    variant: num(line.variant?.packagingCost),
                    product: num(line.product.packagingCost),
                  })
                : 0;
            if (unitCost === null && addOn === null && unitPackaging === 0) continue;
            await tx.orderItem.update({
              where: { id: line.id },
              data: {
                ...(unitCost !== null && { unitCost }),
                ...(addOn !== null && { addOnCost: addOn }),
                ...(unitPackaging > 0 && { unitPackaging }),
              },
            });
            if (unitCost !== null) linesFilled += 1;
          }
        }
        if (ordersFilled + linesFilled > 0) {
          await logCostChanges(tx, actor, [
            {
              entityType: 'ORDER',
              entityId: 'bulk',
              field: 'fillMissing',
              label: `Filled from current costs: ${ordersFilled} orders' fees (estimated), ${linesFilled} item costs`,
              oldValue: null,
              newValue: null,
            },
          ]);
        }
      },
      { timeout: 60_000 },
    );
    return { ordersFilled, linesFilled, ...(await this.missingSummary()) };
  }
}
