"use client";

import { useEffect, useState } from "react";
import type { TooltipContentProps } from "recharts";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import type { SalesDayPoint } from "@/bridge/reports";
import type { ChartConfig } from "@/components/ui/chart";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import {
  formatCompactNumber,
  formatDayKey,
  formatMoneyWhole,
} from "@/lib/format";

/**
 * One hue for every report mark. The theme's chart tokens are a single cyan
 * ramp, so they cannot tell categories apart; --chart-4 is the step that keeps
 * 3:1 contrast on both light and dark cards. Bars carry names as text instead.
 */
export const MARK_COLOR = "var(--chart-4)";

export const percentOf = (part: number, whole: number): number =>
  whole > 0 ? Math.round((part / whole) * 100) : 0;

export interface MeterRow {
  detail?: string;
  id: string;
  label: string;
  /** 0 to 100: bar length relative to the list's reference value. */
  length: number;
  value: string;
}

/** Name, figure and an aligned one-colour bar per row (replaces pies and legends). */
export function MeterList({ rows }: { rows: MeterRow[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((row) => (
        <li className="flex flex-col gap-1.5" key={row.id}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium">{row.label}</span>
            <span className="shrink-0 tabular-nums">
              {row.value}
              {row.detail ? (
                <span className="text-muted-foreground ms-2 text-xs">
                  {row.detail}
                </span>
              ) : null}
            </span>
          </div>
          <div className="bg-muted h-2 overflow-hidden rounded-full">
            <div
              className="h-full rounded-full"
              style={{
                backgroundColor: MARK_COLOR,
                // Keep a visible sliver for tiny non-zero values.
                width: `${row.length > 0 ? Math.max(row.length, 2) : 0}%`,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

const dailySalesConfig = {
  total: { color: MARK_COLOR },
} satisfies ChartConfig;

function DailySalesTooltip({
  active,
  payload,
}: Partial<TooltipContentProps<number, string>>) {
  const point = payload?.[0]?.payload as SalesDayPoint | undefined;
  if (!(active && point)) {
    return null;
  }
  return (
    <div className="bg-popover text-popover-foreground ring-foreground/10 grid gap-1 rounded-lg px-3 py-2 text-xs shadow-lg ring-1">
      <span className="text-muted-foreground">
        {formatDayKey(point.day, "full")}
      </span>
      <span className="text-sm font-semibold tabular-nums">
        {formatMoneyWhole(point.total)}
      </span>
    </div>
  );
}

/** Daily sales columns with Dari dates and compact Dari amounts on the axes. */
export function DailySalesChart({
  data,
  height = 240,
}: {
  data: SalesDayPoint[];
  height?: number;
}) {
  // Recharts measures the DOM, so render the SVG only after mount.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <ChartContainer
      className="w-full"
      config={dailySalesConfig}
      style={{ height }}
    >
      {mounted ? (
        <BarChart data={data} margin={{ bottom: 0, left: 0, right: 0, top: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          {/* Reversed so time runs right to left, like the Dari text around it. */}
          <XAxis
            axisLine={false}
            dataKey="day"
            minTickGap={24}
            reversed
            tickFormatter={(day: string) => formatDayKey(day, "short")}
            tickLine={false}
            tickMargin={8}
          />
          <YAxis
            allowDecimals={false}
            axisLine={false}
            orientation="right"
            tickFormatter={(value: number) => formatCompactNumber(value)}
            tickLine={false}
            tickMargin={8}
            width={64}
          />
          <ChartTooltip
            content={<DailySalesTooltip />}
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
          />
          <Bar
            dataKey="total"
            fill="var(--color-total)"
            maxBarSize={28}
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      ) : null}
    </ChartContainer>
  );
}
