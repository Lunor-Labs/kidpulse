'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Pagination } from '@/components/features/admin/Pagination';
import {
  CostCard,
  SuperAdminOnly,
  costInput,
  ghostButton,
  money,
  parseAmount,
  primaryButton,
  shortDate,
} from '@/components/features/admin/costs/ui';
import { costApi } from '@/lib/costApi';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABEL,
  type Expense,
  type ExpenseCategory,
  type ExpenseFilters,
  type ExpensePage,
} from '@/types/costs';

/** Today's date in Sri Lanka, YYYY-MM-DD. */
function todayColombo(): string {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

function monthRange(offset: number): { from: string; to: string } {
  const [y, m] = todayColombo().split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + offset, 1));
  const last = new Date(Date.UTC(y, m + offset, 0));
  return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
}

const PERIODS = [
  { key: 'this', label: 'This month', range: () => monthRange(0) },
  { key: 'last', label: 'Last month', range: () => monthRange(-1) },
  {
    key: 'year',
    label: 'This year',
    range: () => ({
      from: `${todayColombo().slice(0, 4)}-01-01`,
      to: `${todayColombo().slice(0, 4)}-12-31`,
    }),
  },
  { key: 'all', label: 'All', range: () => ({ from: '', to: '' }) },
] as const;

interface FormState {
  id: string | null;
  spentOn: string;
  category: ExpenseCategory;
  description: string;
  amount: string;
}

const emptyForm = (): FormState => ({
  id: null,
  spentOn: todayColombo(),
  category: 'ADS',
  description: '',
  amount: '',
});

const label = 'mb-1 block text-[0.76rem] font-semibold text-brand-ink-soft';

export function ExpensesClient() {
  const token = useAuthStore((s) => s.accessToken);
  const hydrated = useAuthStore((s) => s.hydrated);
  const isSuperAdmin = useAuthStore((s) => s.user?.role === 'super_admin');

  const [period, setPeriod] = useState<(typeof PERIODS)[number]['key']>('this');
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ExpensePage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);

  const filters: ExpenseFilters = {
    ...PERIODS.find((p) => p.key === period)!.range(),
    category: category || undefined,
    q: debouncedQ || undefined,
  };
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!hydrated || !isSuperAdmin) return;
    let ignore = false;
    costApi
      .expenses({ ...(JSON.parse(filterKey) as ExpenseFilters), page, pageSize: 20 }, token)
      .then((d) => {
        if (ignore) return;
        setData(d);
        setError(null);
      })
      .catch((e: Error) => !ignore && setError(e.message));
    return () => {
      ignore = true;
    };
  }, [hydrated, isSuperAdmin, token, filterKey, page, version]);

  if (!hydrated) return null;
  if (!isSuperAdmin) return <SuperAdminOnly />;

  const amount = parseAmount(form.amount);
  const formValid =
    /^\d{4}-\d{2}-\d{2}$/.test(form.spentOn) &&
    form.description.trim().length > 0 &&
    amount !== null &&
    !Number.isNaN(amount) &&
    amount > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formValid || amount === null) {
      toast.error('Add a date, a description and an amount');
      return;
    }
    setSaving(true);
    const body = {
      spentOn: form.spentOn,
      category: form.category,
      description: form.description.trim(),
      amount,
    };
    try {
      if (form.id) await costApi.updateExpense(form.id, body, token);
      else await costApi.createExpense(body, token);
      toast.success(form.id ? 'Expense updated' : 'Expense added');
      setForm({ ...emptyForm(), spentOn: form.spentOn, category: form.category });
      setVersion((v) => v + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const edit = (x: Expense) => {
    setForm({
      id: x.id,
      spentOn: x.spentOn,
      category: x.category,
      description: x.description,
      amount: String(x.amount),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (x: Expense) => {
    if (!window.confirm(`Delete "${x.description}" (${money(x.amount)})? It stays in the history.`))
      return;
    try {
      await costApi.deleteExpense(x.id, token);
      toast.success('Expense deleted');
      if (form.id === x.id) setForm(emptyForm());
      setVersion((v) => v + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete');
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[0.78rem] font-semibold uppercase tracking-[0.1em] text-brand-ink-soft">
            Super admin
          </p>
          <h1 className="font-chewy text-[2.1rem] leading-tight text-brand-indigo">Expenses</h1>
          <p className="mt-1 max-w-2xl text-[0.9rem] text-brand-ink-soft">
            Running costs that are not part of one order: ads, salaries, rent, bills. They come off
            order profit to give your net profit on the dashboard.
          </p>
        </div>
        <Link href="/admin/costs" className={ghostButton}>
          Product costs & fees →
        </Link>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        <CostCard
          className="lg:col-span-4 lg:self-start"
          title={form.id ? 'Edit expense' : 'Add an expense'}
          subtitle="Kit materials are not expenses: they are counted through product costs."
        >
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className={label} htmlFor="exp-date">
                Date
              </label>
              <input
                id="exp-date"
                type="date"
                value={form.spentOn}
                max={todayColombo()}
                onChange={(e) => setForm({ ...form, spentOn: e.target.value })}
                className={costInput}
              />
            </div>
            <div>
              <label className={label} htmlFor="exp-cat">
                Category
              </label>
              <select
                id="exp-cat"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
                className={costInput}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {EXPENSE_CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="exp-desc">
                Description
              </label>
              <input
                id="exp-desc"
                value={form.description}
                maxLength={200}
                placeholder="e.g. Facebook ads, December"
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className={costInput}
              />
            </div>
            <div>
              <label className={label} htmlFor="exp-amount">
                Amount
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[0.74rem] text-brand-ink-soft">
                  LKR
                </span>
                <input
                  id="exp-amount"
                  inputMode="decimal"
                  value={form.amount}
                  placeholder="0"
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className={cn(costInput, 'pl-11 tabular-nums')}
                />
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={saving || !formValid}
                className={cn(primaryButton, 'flex-1')}
              >
                {saving ? 'Saving…' : form.id ? 'Save changes' : 'Add expense'}
              </button>
              {form.id && (
                <button type="button" onClick={() => setForm(emptyForm())} className={ghostButton}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </CostCard>

        <CostCard
          className="lg:col-span-8"
          title="All expenses"
          actions={
            <button
              type="button"
              onClick={() =>
                costApi.expensesCsv(filters, token).catch((e: Error) => toast.error(e.message))
              }
              className={ghostButton}
            >
              Download CSV
            </button>
          }
        >
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="flex gap-1 rounded-full border border-brand-line p-1">
              {PERIODS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => {
                    setPeriod(p.key);
                    setPage(1);
                  }}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-[0.8rem] font-semibold transition',
                    period === p.key
                      ? 'bg-brand-indigo text-white'
                      : 'text-brand-ink-soft hover:text-brand-indigo',
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              aria-label="Category"
              className={cn(costInput, 'w-auto')}
            >
              <option value="">All categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {EXPENSE_CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search"
              aria-label="Search expenses"
              className={cn(costInput, 'min-w-[140px] flex-1')}
            />
          </div>

          <div className="mb-4 flex items-baseline justify-between rounded-[14px] bg-brand-cream/60 px-4 py-3">
            <span className="text-[0.84rem] font-semibold text-brand-ink-soft">
              {data ? `${data.total} expense${data.total === 1 ? '' : 's'}` : 'Total'}
            </span>
            <span className="font-chewy text-[1.5rem] text-brand-indigo">
              {data ? money(data.totalAmount) : '…'}
            </span>
          </div>

          {error && <p className="mb-3 text-[0.88rem] text-brand-berry">{error}</p>}

          <div className="overflow-x-auto rounded-[14px] border border-brand-line">
            <table className="w-full min-w-[560px] border-collapse text-[0.86rem]">
              <thead className="bg-brand-cream/50 text-left text-[0.7rem] uppercase tracking-wider text-brand-ink-soft">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Date</th>
                  <th className="px-3 py-2.5 font-semibold">Description</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                  <th className="px-3 py-2.5" />
                </tr>
              </thead>
              <tbody className={cn(!data && 'opacity-50')}>
                {data?.items.map((x) => (
                  <tr
                    key={x.id}
                    className={cn(
                      'border-t border-brand-line',
                      form.id === x.id && 'bg-brand-gold/[0.08]',
                    )}
                  >
                    <td className="whitespace-nowrap px-3 py-2.5 text-brand-ink-soft">
                      {shortDate(`${x.spentOn}T06:00:00Z`)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-brand-ink">{x.description}</div>
                      <div className="text-[0.74rem] text-brand-ink-soft">
                        {EXPENSE_CATEGORY_LABEL[x.category] ?? x.category}
                        {x.createdBy && ` · added by ${x.createdBy}`}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-brand-ink">
                      {money(x.amount)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => edit(x)}
                        className="mr-3 text-[0.8rem] font-semibold text-brand-indigo hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(x)}
                        className="text-[0.8rem] font-semibold text-brand-berry-deep hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {data && data.items.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-10 text-center text-brand-ink-soft">
                      No expenses for this period yet.
                    </td>
                  </tr>
                )}
                {!data && !error && (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-brand-ink-soft">
                      Loading…
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {data && data.total > data.pageSize && (
            <Pagination
              className="mt-4"
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={setPage}
              noun="expenses"
            />
          )}
        </CostCard>
      </div>
    </div>
  );
}
