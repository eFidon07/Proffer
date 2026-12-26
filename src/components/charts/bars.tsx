"use client";

import { useState } from "react";
import { Table, Td, Th } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

const colors = ["var(--color-series-1)", "var(--color-series-2)"];

/** Rounds an axis maximum up to a round number whose half is also round. */
function niceMax(n: number) {
  if (n <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((v) => v >= n)!;
}

/** Bar chart for one or two series, with hover details and a table alternative. */
export function Bars({
  label,
  series,
  data,
  format,
  formatAxis = format,
  height = 200,
}: {
  label: string;
  series: string[];
  data: { label: string; values: number[] }[];
  format: (n: number) => string;
  formatAxis?: (n: number) => string;
  height?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = niceMax(Math.max(...data.flatMap((d) => d.values)));
  const ticks = [1, 0.5, 0];

  return (
    <figure>
      <figcaption className="mb-4 flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted">
        <span className="sr-only">{label}</span>
        {series.length > 1 ? (
          <span className="flex gap-4">
            {series.map((s, i) => (
              <span key={s} className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-xs" style={{ background: colors[i] }} />{s}</span>
            ))}
          </span>
        ) : <span>{series[0]}</span>}
        <button type="button" onClick={() => setTable(!table)} className="font-medium text-brand-700 underline underline-offset-2">{table ? "Show chart" : "Show table"}</button>
      </figcaption>

      {table ? (
        <Table>
          <thead><tr><Th>Period</Th>{series.map((s) => <Th key={s} className="text-right">{s}</Th>)}</tr></thead>
          <tbody>{data.map((d) => <tr key={d.label}><Td>{d.label}</Td>{d.values.map((v, i) => <Td key={i} className="tabular text-right">{format(v)}</Td>)}</tr>)}</tbody>
        </Table>
      ) : (
        <div className="grid grid-cols-[auto_1fr] gap-x-3">
          <div aria-hidden className="tabular relative w-13 text-right text-[12px] text-muted" style={{ height }}>
            {ticks.map((t) => <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - t) * 100}%` }}>{formatAxis(max * t)}</span>)}
          </div>
          <div className="relative" style={{ height }} onMouseLeave={() => setActive(null)}>
            {ticks.map((t) => <div key={t} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ top: `${(1 - t) * 100}%` }} />)}
            <div className="absolute inset-0 flex">
              {data.map((d, i) => (
                <button
                  key={d.label}
                  type="button"
                  aria-label={`${d.label}: ${series.map((s, k) => `${s} ${format(d.values[k])}`).join(", ")}`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(i)}
                  className="relative flex flex-1 cursor-default! items-end justify-center gap-0.5 rounded-sm hover:bg-brand-50/70"
                >
                  {d.values.map((v, k) => (
                    <span key={k} className="w-[28%] max-w-6 rounded-t-sm" style={{ height: `${(v / max) * 100}%`, background: colors[k] }} />
                  ))}
                  {active === i && (
                    <span
                      className="pointer-events-none absolute bottom-full z-10 mb-1 rounded-md border border-line bg-white px-3 py-2 text-left text-[13px] whitespace-nowrap shadow-pop"
                      style={i < data.length / 2 ? { left: 0 } : { right: 0 }}
                    >
                      <span className="block text-muted">{d.label}</span>
                      {series.map((s, k) => (
                        <span key={s} className="tabular flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-xs" style={{ background: colors[k] }} />{s} <strong className="ml-auto pl-3 font-semibold">{format(d.values[k])}</strong></span>
                      ))}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
          <span />
          <div aria-hidden className="flex pt-2 text-center text-[12px] text-muted">{data.map((d, i) => <span key={d.label} className={cn("flex-1 whitespace-nowrap", data.length > 6 && i % 2 === 0 && "max-sm:invisible")}>{d.label}</span>)}</div>
        </div>
      )}
    </figure>
  );
}

/** Share of a whole, one labelled bar per row. */
export function ShareBars({ rows }: { rows: { label: string; value: number; display: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3.5 text-sm">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1.5 flex justify-between gap-3"><span className="truncate">{r.label}</span><span className="tabular font-medium">{r.display}</span></div>
          <div aria-hidden className="h-2 rounded-r-sm bg-brand-50"><div className="h-full rounded-r-sm bg-series-1" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
