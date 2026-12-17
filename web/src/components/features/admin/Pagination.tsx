import { cn } from '@/lib/utils';

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  /** Page-size choices; leave out to hide the picker. */
  pageSizes?: number[];
  onPageSizeChange?: (size: number) => void;
  noun?: string;
  className?: string;
}

/** The page numbers to show: first, last, and a window around the current page, gaps as null. */
export function pageWindow(page: number, pageCount: number): Array<number | null> {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const pages = new Set([1, pageCount, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (page >= pageCount - 2)
    [pageCount - 3, pageCount - 2, pageCount - 1].forEach((p) => pages.add(p));
  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const out: Array<number | null> = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

const btn =
  'inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2.5 text-[0.8rem] font-semibold transition-colors';

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  pageSizes,
  onPageSizeChange,
  noun = 'results',
  className,
}: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 text-[0.82rem] text-brand-ink-soft',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span>
          Showing <strong className="text-brand-ink">{from.toLocaleString('en-LK')}</strong>–
          <strong className="text-brand-ink">{to.toLocaleString('en-LK')}</strong> of{' '}
          <strong className="text-brand-ink">{total.toLocaleString('en-LK')}</strong> {noun}
        </span>
        {pageSizes && onPageSizeChange && (
          <label className="flex items-center gap-1.5">
            <span className="sr-only">Rows per page</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded-full border border-brand-line bg-white px-2 py-1 text-[0.78rem] font-semibold text-brand-ink outline-none focus:border-brand-indigo"
            >
              {pageSizes.map((s) => (
                <option key={s} value={s}>
                  {s} / page
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {pageCount > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className={cn(
              btn,
              'border border-brand-line text-brand-ink hover:bg-brand-cream disabled:opacity-40',
            )}
            aria-label="Previous page"
          >
            ‹
          </button>
          {pageWindow(page, pageCount).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} className="px-1">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === page ? 'page' : undefined}
                className={cn(
                  btn,
                  p === page ? 'bg-brand-indigo text-white' : 'text-brand-ink hover:bg-brand-cream',
                )}
              >
                {p}
              </button>
            ),
          )}
          <button
            type="button"
            disabled={page >= pageCount}
            onClick={() => onPageChange(page + 1)}
            className={cn(
              btn,
              'border border-brand-line text-brand-ink hover:bg-brand-cream disabled:opacity-40',
            )}
            aria-label="Next page"
          >
            ›
          </button>
        </div>
      )}
    </nav>
  );
}
