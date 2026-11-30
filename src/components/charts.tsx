"use client";

import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

const revenueConfig = { revenue: { label: "Revenue", color: "var(--chart-2)" } } satisfies ChartConfig;

/** Single-series column chart of revenue per day or month, with hover tooltips. */
export function RevenueChart({ data, className }: { data: { label: string; revenue: number; sales: number }[]; className?: string }) {
  return (
    <ChartContainer config={revenueConfig} className={className ?? "aspect-auto h-64 w-full"}>
      <BarChart accessibilityLayer data={data} margin={{ left: 4, right: 4, top: 16 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
        <YAxis tickLine={false} axisLine={false} width={40} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v))} />
        <ChartTooltip
          cursor={{ fillOpacity: 0.4 }}
          content={
            <ChartTooltipContent
              formatter={(value, _n, item) => (
                <div className="flex w-full flex-col gap-0.5">
                  <span className="font-medium tabular-nums">MVR {Number(value).toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
                  <span className="text-muted-foreground">{(item.payload as { sales: number }).sales} sales</span>
                </div>
              )}
            />
          }
        />
        <Bar dataKey="revenue" fill="var(--color-revenue)" radius={4} maxBarSize={28} />
      </BarChart>
    </ChartContainer>
  );
}

/** Ranked horizontal bars (best sellers, waste by product). Every bar is labelled, so no legend is needed. */
export function RankChart({ data, unit }: { data: { label: string; value: number }[]; unit: string }) {
  const config = { value: { label: unit, color: "var(--chart-2)" } } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className="aspect-auto w-full" style={{ height: Math.max(120, data.length * 34) }}>
      <BarChart accessibilityLayer data={data} layout="vertical" margin={{ left: 0, right: 48 }}>
        <YAxis dataKey="label" type="category" tickLine={false} axisLine={false} width={170} tick={{ fontSize: 12 }} />
        <XAxis type="number" dataKey="value" hide />
        <ChartTooltip cursor={false} content={<ChartTooltipContent hideIndicator formatter={(v) => `${Number(v).toLocaleString()} ${unit}`} />} />
        <Bar dataKey="value" fill="var(--color-value)" radius={4} barSize={18}>
          <LabelList dataKey="value" position="right" offset={8} className="fill-foreground text-xs tabular-nums" />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
