import React from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Blue and orange: told apart by every common form of colour blindness, on light and dark. Orange is always "failed". */
const COLORS = ["var(--ops-chart-1)", "var(--ops-chart-2)"];
const VARS =
  "[--ops-chart-1:#257de0] [--ops-chart-2:#f47230] [--ops-grid:#e2e8f0] [--ops-ink:#475569] [--ops-tip:#ffffff] " +
  "dark:[--ops-chart-1:#338ced] dark:[--ops-chart-2:#e76624] dark:[--ops-grid:#1e293b] dark:[--ops-ink:#94a3b8] dark:[--ops-tip:#0f172a]";

type Row = Record<string, string | number | null>;
type Series = { key: string; label: string };
type Props = {
  title: string; rows: Row[]; x: string; xLabel: (value: string) => string; series: Series[];
  format: (value: number) => string; kind?: "bars" | "lines"; stacked?: boolean;
};

export function OpsChart({ title, rows, x, xLabel, series, format, kind = "bars", stacked }: Props) {
  if (!rows.some((row) => series.some((s) => Number(row[s.key]) > 0))) {
    return <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">Nothing recorded in this period.</p>;
  }
  const axes = (
    <>
      <CartesianGrid stroke="var(--ops-grid)" vertical={false} />
      <XAxis dataKey={x} tickFormatter={xLabel} tick={{ fill: "var(--ops-ink)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
      <YAxis tickFormatter={(v) => format(Number(v))} tick={{ fill: "var(--ops-ink)", fontSize: 11 }} axisLine={false} tickLine={false} width={72} />
      <Tooltip
        cursor={{ fill: "var(--ops-grid)", opacity: 0.5, stroke: "var(--ops-grid)" }}
        contentStyle={{ background: "var(--ops-tip)", border: "1px solid var(--ops-grid)", borderRadius: 8, fontSize: 12 }}
        labelStyle={{ color: "var(--ops-ink)" }}
        itemStyle={{ color: "var(--ops-ink)" }}
        labelFormatter={(v) => xLabel(String(v))}
        formatter={(value, name) => [value === null ? "Not measured" : format(Number(value)), name]}
      />
    </>
  );
  const margin = { left: 0, right: 8, top: 8, bottom: 0 };
  return (
    <figure className={VARS}>
      {series.length > 1 ? (
        <figcaption className="mb-2 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
          {series.map((s, i) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLORS[i] }} aria-hidden />
              {s.label}
            </span>
          ))}
        </figcaption>
      ) : null}
      <div className="h-56 w-full min-w-0" role="img" aria-label={title}>
        <ResponsiveContainer width="100%" height="100%">
          {kind === "bars" ? (
            <BarChart data={rows} margin={margin} barGap={2}>
              {axes}
              {series.map((s, i) => (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={COLORS[i]} stackId={stacked ? "all" : undefined} maxBarSize={24}
                  radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : 0} stroke="var(--ops-tip)" strokeWidth={stacked ? 1 : 0} isAnimationActive={false} />
              ))}
            </BarChart>
          ) : (
            <LineChart data={rows} margin={margin}>
              {axes}
              {series.map((s, i) => (
                <Line key={s.key} dataKey={s.key} name={s.label} stroke={COLORS[i]} strokeWidth={2} dot={false} activeDot={{ r: 4 }} connectNulls isAnimationActive={false} />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-xs text-slate-600 dark:text-slate-300">
        <summary className="cursor-pointer font-medium">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead>
              <tr><th className="py-1 pr-4 font-semibold">Date</th>{series.map((s) => <th key={s.key} className="py-1 pr-4 font-semibold">{s.label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={String(row[x])} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-1 pr-4">{xLabel(String(row[x]))}</td>
                  {series.map((s) => <td key={s.key} className="py-1 pr-4">{row[s.key] === null ? "Not measured" : format(Number(row[s.key]))}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
