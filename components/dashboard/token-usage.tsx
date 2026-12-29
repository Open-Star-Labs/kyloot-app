'use client'

import { useEffect, useState } from 'react'
import { Activity, Coins, MessageSquare, RefreshCw } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Panel, StatCard, buttonStyles } from './primitives'

type UsageData = {
  totalInputTokens: number
  totalOutputTokens: number
  totalRequests: number
  estimatedRequests: number
  daily: { date: string; inputTokens: number; outputTokens: number; totalTokens: number }[]
  providers: { provider: string; tokens: number }[]
}

const number = (value: number) => new Intl.NumberFormat('en-US', { notation: value > 999999 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value)

export function TokenUsage() {
  const [data, setData] = useState<UsageData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  async function load() {
    setLoading(true); setError('')
    try {
      const response = await fetch('/api/usage/tokens', { cache: 'no-store' })
      const result = await response.json() as UsageData & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not load token usage.')
      setData(result)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load token usage.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])

  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-end"><button type="button" onClick={() => void load()} disabled={loading} className={buttonStyles.secondary}><RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Refresh</button></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total tokens" value={data ? number(data.totalInputTokens + data.totalOutputTokens) : '—'} icon={Coins} />
        <StatCard label="Input tokens" value={data ? number(data.totalInputTokens) : '—'} icon={Activity} />
        <StatCard label="Output tokens" value={data ? number(data.totalOutputTokens) : '—'} icon={Activity} />
        <StatCard label="Requests" value={data ? number(data.totalRequests) : '—'} icon={MessageSquare} />
      </div>
      <Panel title="Token consumption" description="Daily input and output tokens over the last 30 days.">
        <div className="h-80 w-full p-3 pt-6">
          {loading && !data ? <p className="p-8 text-center text-sm text-muted-foreground">Loading usage…</p> :
            data?.daily.length ? <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.daily} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="inputTokensFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--primary)" stopOpacity={0.28} /><stop offset="95%" stopColor="var(--primary)" stopOpacity={0.02} /></linearGradient>
                  <linearGradient id="outputTokensFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.25} /><stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0.02} /></linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(value: string) => value.slice(5)} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={number} />
                <Tooltip formatter={(value) => number(Number(value))} contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12 }} />
                <Legend />
                <Area type="monotone" dataKey="inputTokens" name="Input tokens" stroke="var(--primary)" fill="url(#inputTokensFill)" strokeWidth={2} />
                <Area type="monotone" dataKey="outputTokens" name="Output tokens" stroke="var(--chart-2)" fill="url(#outputTokensFill)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer> : <div className="flex h-full flex-col items-center justify-center gap-2 text-center"><Activity className="size-8 text-muted-foreground" /><p className="text-sm font-medium">No token usage yet</p><p className="text-xs text-muted-foreground">Token data appears here after successful AI requests.</p></div>}
        </div>
      </Panel>
      <Panel title="Usage by provider" description="Total recorded tokens grouped by connected AI service.">
        <div className="divide-y divide-border">
          {!data?.providers.length ? <p className="p-5 text-sm text-muted-foreground">No provider usage recorded yet.</p> : data.providers.sort((a,b) => b.tokens-a.tokens).map((provider) => (
            <div key={provider.provider} className="flex items-center justify-between gap-3 p-4 text-sm"><span className="font-medium capitalize">{provider.provider}</span><span className="tabular-nums text-muted-foreground">{number(provider.tokens)} tokens</span></div>
          ))}
        </div>
      </Panel>
      {data && data.estimatedRequests > 0 && <p className="text-xs text-muted-foreground">{data.estimatedRequests} requests use estimated token counts because the provider did not return usage metadata.</p>}
      {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    </div>
  )
}
