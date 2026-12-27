import { ArrowRight, Coins, Gauge, MessageSquareText, Plus, Zap } from 'lucide-react'
import Link from 'next/link'
import { ModelShare } from '@/components/dashboard/model-share'
import { buttonStyles, PageContainer, PageHeader, Panel, StatCard } from '@/components/dashboard/primitives'
import { UsageChart } from '@/components/dashboard/usage-chart'
import { getConversations, getDailyUsage, getModelUsage } from '@/lib/api/services'
import { formatCompact, formatCurrency, formatDate } from '@/lib/format'
import { getModel } from '@/lib/models'
import { requireAccount } from '@/lib/server/account'

function pctChange(curr: number, prev: number) {
  const v = ((curr - prev) / prev) * 100
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`
}

export default async function OverviewPage() {
  const [account, daily, models, conversations] = await Promise.all([
    requireAccount(),
    getDailyUsage(),
    getModelUsage(),
    getConversations(),
  ])
  const last = daily.slice(-30)
  const prev = daily.slice(-60, -30)
  const sum = (arr: typeof daily, k: 'requests' | 'tokens' | 'cost') => arr.reduce((a, d) => a + d[k], 0)
  const avgLatency = Math.round(last.reduce((a, d) => a + d.latency, 0) / last.length)
  const prevLatency = Math.round(prev.reduce((a, d) => a + d.latency, 0) / prev.length)

  return (
    <PageContainer>
      <PageHeader
        title={account.name ? `Welcome, ${account.name}` : 'Welcome'}
        description={account.email}
        actions={
          <>
            <Link href="/dashboard/api" className={buttonStyles.secondary}>
              <Plus className="size-4" aria-hidden="true" />
              New key
            </Link>
            <Link href="/dashboard/chat" className={buttonStyles.primary}>
              <MessageSquareText className="size-4" aria-hidden="true" />
              New chat
            </Link>
          </>
        }
      />

      <div role="note" className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">Usage, model mix, and conversation previews on this dashboard are sample data until their live services are connected.</div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Requests" value={formatCompact(sum(last, 'requests'))} delta={pctChange(sum(last, 'requests'), sum(prev, 'requests'))} icon={Zap} />
        <StatCard label="Tokens processed" value={formatCompact(sum(last, 'tokens'))} delta={pctChange(sum(last, 'tokens'), sum(prev, 'tokens'))} icon={Coins} />
        <StatCard label="Spend" value={formatCurrency(sum(last, 'cost'))} delta={pctChange(sum(last, 'cost'), sum(prev, 'cost'))} icon={Coins} positive={false} />
        <StatCard label="Avg. latency" value={`${avgLatency}ms`} delta={pctChange(avgLatency, prevLatency)} icon={Gauge} positive={avgLatency <= prevLatency} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Panel title="Activity" description="Daily volume across all keys">
          <div className="p-5 md:p-6">
            <UsageChart data={daily} />
          </div>
        </Panel>
        <Panel
          title="Model mix"
          description="Share of tokens, 30 days"
          action={
            <Link href="/dashboard/usage" className="text-sm text-primary hover:underline">
              Details
            </Link>
          }
        >
          <div className="p-5 md:p-6">
            <ModelShare usage={models} />
          </div>
        </Panel>
      </div>

      <Panel
        title="Recent conversations"
        action={
          <Link href="/dashboard/history" className="group inline-flex items-center gap-1 text-sm text-primary hover:underline">
            View all
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      >
        <ul className="divide-y divide-border">
          {conversations.slice(0, 4).map((c) => (
            <li key={c.id}>
              <Link href={`/dashboard/chat?model=${encodeURIComponent(c.modelId)}`} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-surface md:px-6">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                  <MessageSquareText className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{c.title}</p>
                  <p className="truncate text-sm text-muted-foreground">{c.preview}</p>
                </div>
                <div className="hidden shrink-0 flex-col items-end gap-0.5 text-xs text-muted-foreground sm:flex">
                  <span>{getModel(c.modelId)?.name}</span>
                  <span>{formatDate(c.updatedAt, { month: 'short', day: 'numeric' })}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </PageContainer>
  )
}
