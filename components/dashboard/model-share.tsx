import type { ModelUsage } from '@/lib/api/types'
import { formatCompact, formatCurrency } from '@/lib/format'
import { getModel } from '@/lib/models'

export function ModelShare({ usage, showCost = false }: { usage: ModelUsage[]; showCost?: boolean }) {
  const total = usage.reduce((a, u) => a + u.tokens, 0)
  return (
    <ul className="flex flex-col gap-4">
      {usage.map((u, i) => {
        const pct = (u.tokens / total) * 100
        return (
          <li key={u.modelId} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate font-medium">{getModel(u.modelId)?.name ?? u.modelId}</span>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">
                {showCost ? formatCurrency(u.cost) : `${formatCompact(u.tokens)} · ${pct.toFixed(0)}%`}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-accent">
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, background: i === 0 ? 'var(--chart-1)' : i === 1 ? 'var(--chart-2)' : 'var(--chart-3)' }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
