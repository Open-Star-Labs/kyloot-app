import type { Metadata } from 'next'
import { ModelShare } from '@/components/dashboard/model-share'
import { PageContainer, PageHeader, Panel } from '@/components/dashboard/primitives'
import { UsageChart } from '@/components/dashboard/usage-chart'
import { getAccount, getDailyUsage, getModelUsage, isApiConfigured } from '@/lib/api/services'
import { formatCompact, formatCurrency, formatNumber } from '@/lib/format'
import { getModel } from '@/lib/models'

export const metadata: Metadata = { title: 'Usage' }

export default async function UsagePage() {
  if (!isApiConfigured) {
    return (
      <PageContainer>
        <PageHeader title="Usage statistics" description="Your real usage will appear here after the provider and analytics services are connected." />
        <Panel title="Usage analytics not connected">
          <p className="p-6 text-sm leading-6 text-muted-foreground">
            No sample metrics are shown. Connect the live KYLOOT API and usage tracking service before displaying requests, tokens, spend, or latency.
          </p>
        </Panel>
      </PageContainer>
    )
  }

  const [daily, models, account] = await Promise.all([getDailyUsage(), getModelUsage(), getAccount()])
  const monthTokens = daily.slice(-19).reduce((a, d) => a + d.tokens, 0)
  const pct = Math.min(100, (monthTokens / account.monthlyTokenLimit) * 100)

  return (
    <PageContainer>
      <PageHeader title="Usage statistics" description="Requests, tokens, spend, and latency across every key and model." />
      <Panel>
        <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:gap-8 md:p-6">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">Monthly token allowance</p>
            <p className="font-heading text-2xl font-semibold">
              {formatCompact(monthTokens)} <span className="text-base text-muted-foreground">/ {formatCompact(account.monthlyTokenLimit)}</span>
            </p>
          </div>
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-2.5 overflow-hidden rounded-full bg-accent" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Token allowance used">
              <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-xs text-muted-foreground">{pct.toFixed(0)}% used</p>
          </div>
        </div>
      </Panel>
      <Panel title="Daily breakdown">
        <div className="p-5 md:p-6">
          <UsageChart data={daily} metrics={['requests', 'tokens', 'cost', 'latency']} variant="bar" defaultRange={30} height={320} />
        </div>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Panel title="Spend by model" description="Last 30 days">
          <div className="p-5 md:p-6"><ModelShare usage={models} showCost /></div>
        </Panel>
        <Panel title="Model detail">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="px-5 py-3 font-medium md:px-6">Model</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">Requests</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">Tokens</th>
                <th scope="col" className="px-5 py-3 text-right font-medium md:px-6">Cost</th>
              </tr></thead>
              <tbody className="divide-y divide-border">
                {models.map((m) => (
                  <tr key={m.modelId} className="hover:bg-surface">
                    <td className="px-5 py-3 font-medium md:px-6">{getModel(m.modelId)?.name ?? m.modelId}</td>
                    <td className="px-3 py-3 text-right font-mono text-xs">{formatNumber(m.requests)}</td>
                    <td className="px-3 py-3 text-right font-mono text-xs">{formatCompact(m.tokens)}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs md:px-6">{formatCurrency(m.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </PageContainer>
  )
}
