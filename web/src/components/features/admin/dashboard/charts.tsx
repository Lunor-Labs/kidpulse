'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/* ---------- formatting ---------- */

export function lkr(v: number): string {
  return `LKR ${Math.round(v).toLocaleString('en-LK')}`;
}

/** Short money for axes: LKR 950, LKR 12.5k, LKR 1.2M. */
export function lkrCompact(v: number): string {
  if (v >= 1_000_000) return `${trim(v / 1_000_000)}M`;
  if (v >= 1_000) return `${trim(v / 1_000)}k`;
  return String(Math.round(v));
}

function trim(n: number): string {
  return n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, '');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A bucket key (YYYY-MM-DD, Colombo date) as a label. */
export function bucketLabel(date: string, bucket: 'day' | 'week' | 'month', long = false): string {
  const [y, m, d] = date.split('-').map(Number);
  if (bucket === 'month')
    return long ? `${MONTHS[m - 1]} ${y}` : `${MONTHS[m - 1]} ’${String(y).slice(2)}`;
  const day = `${d} ${MONTHS[m - 1]}`;
  if (bucket === 'week') return long ? `Week of ${day} ${y}` : day;
  return long ? `${day} ${y}` : day;
}

/** A round axis top above max, and the gridline steps to it. */
export function niceScale(max: number, ticks = 4): { top: number; step: number } {
  if (max <= 0) return { top: ticks, step: 1 };
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  return { top: step * Math.ceil(max / step), step };
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A bar with a 4px rounded data end and a square baseline. */
function barPath(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/* ---------- column chart ---------- */

interface ColumnChartProps {
  points: Array<{ date: string; value: number; orders: number; revenue: number }>;
  bucket: 'day' | 'week' | 'month';
  format: (v: number) => string;
  axisFormat: (v: number) => string;
  height?: number;
  emptyText?: string;
}

const M = { top: 14, right: 6, bottom: 26, left: 48 };

export function ColumnChart({
  points,
  bucket,
  format,
  axisFormat,
  height = 260,
  emptyText,
}: ColumnChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const max = Math.max(0, ...points.map((p) => p.value));
  const { top, step } = niceScale(max);
  const n = Math.max(1, points.length);
  const slot = plotW / n;
  const barW = Math.max(2, Math.min(24, slot * 0.62));
  const y = (v: number) => M.top + plotH - (v / top) * plotH;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 58))));
  const hovered = hover !== null ? points[hover] : null;

  return (
    <div
      ref={ref}
      className="relative w-full"
      style={{ height }}
      onMouseLeave={() => setHover(null)}
    >
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Column chart" className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={M.left}
                x2={width - M.right}
                y1={y(t)}
                y2={y(t)}
                stroke="#ece7f5"
                strokeWidth={1}
              />
              <text
                x={M.left - 8}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
                className="fill-brand-ink-soft text-[10.5px]"
              >
                {axisFormat(t)}
              </text>
            </g>
          ))}
          {points.map((p, i) => {
            const cx = M.left + slot * i + slot / 2;
            const h = Math.max(0, y(0) - y(p.value));
            return (
              <g key={p.date}>
                {hover === i && (
                  <rect
                    x={M.left + slot * i}
                    y={M.top}
                    width={slot}
                    height={plotH}
                    className="fill-brand-indigo/[0.05]"
                  />
                )}
                {h > 0 && (
                  <path
                    d={barPath(cx - barW / 2, y(p.value), barW, h)}
                    className={cn(
                      'transition-opacity',
                      hover === i ? 'fill-brand-indigo-deep' : 'fill-brand-indigo',
                      hover !== null && hover !== i && 'opacity-40',
                    )}
                  />
                )}
                {i % labelEvery === 0 && (
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-brand-ink-soft text-[10.5px]"
                  >
                    {bucketLabel(p.date, bucket)}
                  </text>
                )}
                {/* Hit target: the whole column slot, taller and wider than the bar. */}
                <rect
                  x={M.left + slot * i}
                  y={M.top}
                  width={slot}
                  height={plotH + M.bottom}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                  onTouchStart={() => setHover(i)}
                />
              </g>
            );
          })}
          <line
            x1={M.left}
            x2={width - M.right}
            y1={y(0)}
            y2={y(0)}
            stroke="#cfc6e6"
            strokeWidth={1}
          />
        </svg>
      )}

      {max === 0 && emptyText && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-6 text-[0.88rem] text-brand-ink-soft">
          {emptyText}
        </div>
      )}

      {hovered && hover !== null && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-[150px] -translate-x-1/2 rounded-[12px] border border-brand-line bg-white px-3 py-2 text-[0.78rem] shadow-[0_10px_30px_-12px_rgba(19,8,96,0.35)]"
          style={{ left: Math.min(Math.max(M.left + slot * hover + slot / 2, 80), width - 80) }}
        >
          <div className="font-semibold text-brand-ink">
            {bucketLabel(hovered.date, bucket, true)}
          </div>
          <div className="mt-1 flex justify-between gap-4 text-brand-ink-soft">
            Revenue <span className="font-semibold text-brand-ink">{lkr(hovered.revenue)}</span>
          </div>
          <div className="flex justify-between gap-4 text-brand-ink-soft">
            Orders <span className="font-semibold text-brand-ink">{hovered.orders}</span>
          </div>
        </div>
      )}

      <table className="sr-only">
        <caption>Values per period</caption>
        <tbody>
          {points.map((p) => (
            <tr key={p.date}>
              <th scope="row">{bucketLabel(p.date, bucket, true)}</th>
              <td>{format(p.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- sparkline ---------- */

export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map(
    (v, i) => `${(i / (values.length - 1)) * 100},${30 - ((v - min) / span) * 26 - 2}`,
  );
  return (
    <svg
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      className={cn('h-8 w-full', className)}
      aria-hidden
    >
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/* ---------- labelled horizontal bars ---------- */

export interface BarRow {
  key: string;
  label: string;
  value: number;
  /** Shown on the right; the bar length follows `value`. */
  valueLabel: string;
  sub?: string;
  href?: string;
}

export function BarList({
  rows,
  emptyText = 'Nothing yet',
}: {
  rows: BarRow[];
  emptyText?: string;
}) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (rows.length === 0 || max === 0) {
    return <p className="py-6 text-center text-[0.88rem] text-brand-ink-soft">{emptyText}</p>;
  }
  return (
    <ul className="space-y-1">
      {rows.map((r) => {
        const body = (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-[0.86rem] font-semibold text-brand-ink">
                {r.label}
              </span>
              <span className="shrink-0 text-[0.86rem] font-bold text-brand-ink">
                {r.valueLabel}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-r-[4px] bg-brand-line/70">
                <div
                  className="h-full rounded-r-[4px] bg-brand-indigo transition-[width] duration-500"
                  style={{ width: `${r.value > 0 ? Math.max(1.5, (r.value / max) * 100) : 0}%` }}
                />
              </div>
              {r.sub && (
                <span className="w-[92px] shrink-0 text-right text-[0.74rem] text-brand-ink-soft">
                  {r.sub}
                </span>
              )}
            </div>
          </>
        );
        return (
          <li key={r.key}>
            {r.href ? (
              <Link
                href={r.href}
                className="block rounded-[10px] px-2 py-2 transition-colors hover:bg-brand-cream/60"
              >
                {body}
              </Link>
            ) : (
              <div className="px-2 py-2">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
