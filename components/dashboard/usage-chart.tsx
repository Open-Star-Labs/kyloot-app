'use client'

import { useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DailyUsage } from '@/lib/api/types'
import { formatCompact, formatCurrency, formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'

type Metric = 'requests' | 'tokens' | 'cost' | 'latency'

const METRICS: { key: Metric; label: string; format: (n: number) => string }[] = [
  { key: 'requests', label: 'Requests', format: formatCompact },
  { key: 'tokens', label: 'Tokens', format: formatCompact },
  { key: 'cost', label: 'Spend', format: formatCurrency },
  { key: 'latency', label: 'Latency', format: (n) => `${n}ms` },
]

const RANGES = [7, 30, 90] as const

export function UsageChart({
  data,
  metrics = ['requests', 'tokens', 'cost'],
  defaultRange = 30,
  variant = 'area',
  height = 280,
}: {
  data: DailyUsage[]
  metrics?: Metric[]
  defaultRange?: (typeof RANGES)[number]
  variant?: 'area' | 'bar'
  height?: number
}) {
  const [metric, setMetric] = useState<Metric>(metrics[0])
  const [range, setRange] = useState<number>(defaultRange)
  const current = METRICS.find((m) => m.key === metric)!
  const slice = data.slice(-range)

  const tooltip = (
    <Tooltip
      cursor={{ stroke: 'var(--border)', fill: 'var(--accent)' }}
      content={({ active, payload, label }) =>
        active && payload?.length ? (
          <div className="rounded-xl border border-border bg-popover px-3 py-2 text-sm shadow-xl">
            <p className="text-xs text-muted-foreground">{formatDate(String(label))}</p>
            <p className="font-medium">
              {current.format(Number(payload[0].value))} <span className="text-muted-foreground">{current.label.toLowerCase()}</span>
            </p>
          </div>
        ) : null
      }
    />
  )

  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="var(--border)" />
      <XAxis
        dataKey="date"
        tickLine={false}
        axisLine={false}
        tickMargin={10}
        minTickGap={32}
        tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
        tickFormatter={(v) => formatDate(v, { month: 'short', day: 'numeric' })}
      />
      <YAxis
        tickLine={false}
        axisLine={false}
        width={52}
        tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
        tickFormatter={(v) => (metric === 'cost' ? `$${formatCompact(v)}` : formatCompact(v))}
      />
    </>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-accent p-1" role="group" aria-label="Metric">
          {METRICS.filter((m) => metrics.includes(m.key)).map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setMetric(m.key)}
              aria-pressed={metric === m.key}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-all',
                metric === m.key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="inline-flex gap-1" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              aria-pressed={range === r}
              className={cn(
                'rounded-md px-2.5 py-1 font-mono text-xs transition-colors',
                range === r ? 'bg-inverse text-inverse-foreground' : 'text-muted-foreground hover:bg-accent',
              )}
            >
              {r}d
            </button>
          ))}
        </div>
      </div>

      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          {variant === 'bar' ? (
            <BarChart data={slice} margin={{ left: 0, right: 4, top: 8 }}>
              {axes}
              {tooltip}
              <Bar dataKey={metric} fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          ) : (
            <AreaChart data={slice} margin={{ left: 0, right: 4, top: 8 }}>
              <defs>
                <linearGradient id="usageFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                </linearGradient>
              </defs>
              {axes}
              {tooltip}
              <Area
                type="monotone"
                dataKey={metric}
                stroke="var(--chart-1)"
                strokeWidth={2}
                fill="url(#usageFill)"
                activeDot={{ r: 5, fill: 'var(--chart-2)', stroke: 'var(--card)', strokeWidth: 2 }}
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  )
}
