import type { Prisma } from '@prisma/client';
import { AppError } from '../lib/AppError';
import { round2 } from '../lib/costs';
import { prisma } from '../lib/prisma';
import type { AuthUser } from '../types/express';
import type { ExpenseInput } from '../types/adminSchemas';
import { type CostChangeEntry, logCostChanges } from './CostService';

export interface ExpenseDto {
  id: string;
  /** YYYY-MM-DD */
  spentOn: string;
  category: string;
  description: string;
  amount: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseListQuery {
  page: number;
  pageSize: number;
  q?: string;
  category?: string;
  /** YYYY-MM-DD, inclusive */
  from?: string;
  to?: string;
}

const day = (s: string) => new Date(`${s}T00:00:00.000Z`);

function toDto(row: {
  id: string;
  spentOn: Date;
  category: string;
  description: string;
  amount: Prisma.Decimal;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}): ExpenseDto {
  return {
    id: row.id,
    spentOn: row.spentOn.toISOString().slice(0, 10),
    category: row.category,
    description: row.description,
    amount: Number(row.amount),
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function describe(e: { spentOn: string; category: string; description: string; amount: number }) {
  return `${e.spentOn} · ${e.category} · ${e.description} · ${e.amount.toFixed(2)}`;
}

export class ExpenseService {
  private where(query: Omit<ExpenseListQuery, 'page' | 'pageSize'>): Prisma.ExpenseWhereInput {
    return {
      deletedAt: null,
      ...(query.category && { category: query.category }),
      ...(query.q && { description: { contains: query.q, mode: 'insensitive' } }),
      ...((query.from || query.to) && {
        spentOn: {
          ...(query.from && { gte: day(query.from) }),
          ...(query.to && { lte: day(query.to) }),
        },
      }),
    };
  }

  async list(query: ExpenseListQuery) {
    const where = this.where(query);
    const [total, sum, rows] = await Promise.all([
      prisma.expense.count({ where }),
      prisma.expense.aggregate({ where, _sum: { amount: true } }),
      prisma.expense.findMany({
        where,
        orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    return {
      items: rows.map(toDto),
      total,
      totalAmount: Number(sum._sum.amount ?? 0),
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async all(query: Omit<ExpenseListQuery, 'page' | 'pageSize'>): Promise<ExpenseDto[]> {
    const rows = await prisma.expense.findMany({
      where: this.where(query),
      orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(toDto);
  }

  async create(actor: AuthUser, input: ExpenseInput): Promise<ExpenseDto> {
    return prisma.$transaction(async (tx) => {
      const row = await tx.expense.create({
        data: {
          spentOn: day(input.spentOn),
          category: input.category,
          description: input.description,
          amount: round2(input.amount),
          createdById: actor.id,
          createdBy: actor.email,
        },
      });
      const dto = toDto(row);
      await logCostChanges(tx, actor, [
        {
          entityType: 'EXPENSE',
          entityId: row.id,
          field: 'created',
          label: input.description,
          oldValue: null,
          newValue: describe(dto),
        },
      ]);
      return dto;
    });
  }

  async update(actor: AuthUser, id: string, input: ExpenseInput): Promise<ExpenseDto> {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.expense.findFirst({ where: { id, deletedAt: null } });
      if (!existing) throw new AppError('Expense not found', 404);
      const row = await tx.expense.update({
        where: { id },
        data: {
          spentOn: day(input.spentOn),
          category: input.category,
          description: input.description,
          amount: round2(input.amount),
        },
      });
      const before = toDto(existing);
      const after = toDto(row);
      if (describe(before) !== describe(after)) {
        const entry: CostChangeEntry = {
          entityType: 'EXPENSE',
          entityId: id,
          field: 'updated',
          label: input.description,
          oldValue: describe(before),
          newValue: describe(after),
        };
        await logCostChanges(tx, actor, [entry]);
      }
      return after;
    });
  }

  /** Kept in the database and the history; just no longer counted. */
  async remove(actor: AuthUser, id: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.expense.findFirst({ where: { id, deletedAt: null } });
      if (!existing) throw new AppError('Expense not found', 404);
      await tx.expense.update({ where: { id }, data: { deletedAt: new Date() } });
      await logCostChanges(tx, actor, [
        {
          entityType: 'EXPENSE',
          entityId: id,
          field: 'deleted',
          label: existing.description,
          oldValue: describe(toDto(existing)),
          newValue: null,
        },
      ]);
    });
  }
}
