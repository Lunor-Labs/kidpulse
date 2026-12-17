'use client';

import { useEffect, useRef, useState } from 'react';
import {
  bucketLabel,
  lkr,
  lkrCompact,
  niceScale,
} from '@/components/features/admin/dashboard/charts';
import { cn } from '@/lib/utils';
import type { ProfitSummary } from '@/types/costs';

const M = { top: 14, right: 6, bottom: 26, left: 52 };

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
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

/** Net profit per period: columns above the line for profit, below it for a loss. */
export function ProfitChart({
  series,
  bucket,
  height = 240,
}: {
  series: ProfitSummary['series'];
  bucket: ProfitSummary['range']['bucket'];
  height?: number;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);

  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const max = Math.max(0, ...series.map((p) => p.netProfit));
  const min = Math.min(0, ...series.map((p) => p.netProfit));
  const { top, step } = niceScale(Math.max(max, -min, 1));
  const lo = min < 0 ? -step * Math.ceil(-min / step) : 0;
  const hi = max > 0 || min === 0 ? top : 0;
  const span = hi - lo || 1;
  const y = (v: number) => M.top + ((hi - v) / span) * plotH;
  const ticks: number[] = [];
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Math.round(t));
  const n = Math.max(1, series.length);
  const slot = plotW / n;
  const barW = Math.max(2, Math.min(22, slot * 0.6));
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 58))));
  const hovered = hover !== null ? series[hover] : null;
  const empty = series.every((p) => p.netProfit === 0);

  return (
    <div
      ref={ref}
      className="relative w-full"
      style={{ height }}
      onMouseLeave={() => setHover(null)}
    >
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label="Net profit per period"
          className="block"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke="#ece7f5" />
              <text
                x={M.left - 8}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
                className="fill-brand-ink-soft text-[10.5px]"
              >
                {t < 0 ? `−${lkrCompact(-t)}` : lkrCompact(t)}
              </text>
            </g>
          ))}
          {series.map((p, i) => {
            const cx = M.left + slot * i + slot / 2;
            const y0 = y(0);
            const y1 = y(p.netProfit);
            const h = Math.abs(y1 - y0);
            const r = Math.min(4, barW / 2, h);
            const x = cx - barW / 2;
            // Rounded at the data end only: the top for profit, the bottom for a loss.
            const d =
              p.netProfit >= 0
                ? `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + barW - r} Q${x + barW},${y1} ${x + barW},${y1 + r} V${y0} Z`
                : `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + barW - r} Q${x + barW},${y1} ${x + barW},${y1 - r} V${y0} Z`;
            return (
              <g key={p.key}>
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
                    d={d}
                    className={cn(
                      'transition-opacity',
                      p.netProfit >= 0 ? 'fill-brand-indigo' : 'fill-brand-berry',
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
                    {bucketLabel(p.key, bucket)}
                  </text>
                )}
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
          <line x1={M.left} x2={width - M.right} y1={y(0)} y2={y(0)} stroke="#cfc6e6" />
        </svg>
      )}

      {empty && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-6 text-[0.88rem] text-brand-ink-soft">
          No profit or expenses in this period yet
        </div>
      )}

      {hovered && hover !== null && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-[190px] -translate-x-1/2 rounded-[12px] border border-brand-line bg-white px-3 py-2 text-[0.78rem] shadow-[0_10px_30px_-12px_rgba(19,8,96,0.35)]"
          style={{ left: Math.min(Math.max(M.left + slot * hover + slot / 2, 100), width - 100) }}
        >
          <div className="font-semibold text-brand-ink">
            {bucketLabel(hovered.key, bucket, true)}
          </div>
          {[
            ['Revenue', hovered.revenue],
            ['Order profit', hovered.orderProfit],
            ['Expenses', -hovered.expenses],
          ].map(([label, v]) => (
            <div
              key={label as string}
              className="mt-0.5 flex justify-between gap-4 text-brand-ink-soft"
            >
              {label}
              <span className="font-semibold text-brand-ink">
                {(v as number) < 0 ? `− ${lkr(-(v as number))}` : lkr(v as number)}
              </span>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-4 border-t border-brand-line pt-1 font-semibold text-brand-ink">
            Net profit
            <span>
              {hovered.netProfit < 0 ? `− ${lkr(-hovered.netProfit)}` : lkr(hovered.netProfit)}
            </span>
          </div>
        </div>
      )}

      <table className="sr-only">
        <caption>Profit per period</caption>
        <thead>
          <tr>
            <th>Period</th>
            <th>Revenue</th>
            <th>Order profit</th>
            <th>Expenses</th>
            <th>Net profit</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.key}>
              <th scope="row">{bucketLabel(p.key, bucket, true)}</th>
              <td>{lkr(p.revenue)}</td>
              <td>{lkr(p.orderProfit)}</td>
              <td>{lkr(p.expenses)}</td>
              <td>{lkr(p.netProfit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
