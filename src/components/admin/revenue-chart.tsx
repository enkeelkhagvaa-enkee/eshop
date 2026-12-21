"use client";

import { useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatDate, formatPrice, formatShortDate } from "@/lib/utils";

const config = { revenue: { label: "Орлого", color: "var(--chart-1)" } } satisfies ChartConfig;

export function RevenueChart({ series }: { series: { date: string; revenueMnt: number }[] }) {
  const [range, setRange] = useState("30");
  const data = series.slice(-Number(range)).map((d) => ({ date: d.date, revenue: d.revenueMnt }));
  const total = data.reduce((s, d) => s + d.revenue, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Орлого</CardTitle>
        <CardDescription>
          Сүүлийн {range} хоногт {formatPrice(Math.round(total))}
        </CardDescription>
        <CardAction>
          <ToggleGroup variant="outline" size="sm" value={[range]} onValueChange={(v) => v[0] && setRange(v[0])}>
            <ToggleGroupItem value="30">30 хоног</ToggleGroupItem>
            <ToggleGroupItem value="90">90 хоног</ToggleGroupItem>
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-auto h-64 w-full">
          <AreaChart data={data} margin={{ left: 4, right: 8 }}>
            <defs>
              <linearGradient id="fillRevenue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-revenue)" stopOpacity={0.35} />
                <stop offset="95%" stopColor="var(--color-revenue)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} tickFormatter={formatShortDate} />
            <YAxis
              width={48}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: number) => (v >= 1_000_000 ? `₮${(v / 1_000_000).toFixed(1)} сая` : v >= 1000 ? `₮${Math.round(v / 1000)} мян` : `₮${v}`)}
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  indicator="dot"
                  labelFormatter={(_, p) => formatDate(p[0].payload.date)}
                  formatter={(v) => (
                    <span className="flex w-full justify-between gap-4">
                      <span className="text-muted-foreground">Орлого</span>
                      <span className="font-medium tabular-nums">{formatPrice(Number(v))}</span>
                    </span>
                  )}
                />
              }
            />
            <Area dataKey="revenue" type="monotone" fill="url(#fillRevenue)" stroke="var(--color-revenue)" strokeWidth={2} />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
