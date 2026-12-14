"use client";

import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface TrendSeries {
  key: string;
  label: string;
  color: string;
}

// Colours follow the theme tokens, so the grid and labels stay quiet in light and dark.
const GRID = "var(--color-line)";
const LABEL = "var(--color-muted)";

/**
 * Line chart for values over dates, with a soft fill under a single line so the shape reads at a glance.
 * Missing values leave gaps rather than inventing points.
 */
export function TrendChart({ data, series, unit, height = 220, reversed = false }: {
  data: Record<string, string | number | null>[];
  series: TrendSeries[];
  unit?: string;
  height?: number;
  reversed?: boolean;
}) {
  if (data.length === 0) return null;
  const fill = series.length === 1;
  return (
    <div dir="ltr" style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          {fill && (
            <defs>
              {series.map((s) => (
                <linearGradient key={s.key} id={`trend-fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
          )}
          <CartesianGrid stroke={GRID} strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: LABEL }} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis reversed={reversed} tick={{ fontSize: 11, fill: LABEL }} tickLine={false} axisLine={false} domain={["auto", "auto"]} tickCount={5} tickFormatter={(v: number) => String(Math.round(v * 100) / 100)} unit={unit ? ` ${unit}` : undefined} width={64} />
          <Tooltip
            cursor={{ stroke: GRID }}
            contentStyle={{ borderRadius: 12, border: "1px solid var(--color-line)", background: "var(--color-surface)", color: "var(--color-ink)", fontSize: 12, boxShadow: "var(--shadow-lift)" }}
            formatter={(v) => (typeof v === "number" ? `${Math.round(v * 100) / 100}${unit ? ` ${unit}` : ""}` : v)}
          />
          {fill && series.map((s) => (
            <Area key={`a-${s.key}`} type="monotone" dataKey={s.key} stroke="none" fill={`url(#trend-fill-${s.key})`} connectNulls={false} isAnimationActive={false} legendType="none" tooltipType="none" />
          ))}
          {series.map((s) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.25} dot={{ r: 2.5, strokeWidth: 0, fill: s.color }} activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--color-surface)" }} connectNulls={false} isAnimationActive={false} />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
