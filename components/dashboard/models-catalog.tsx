'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Bot, Search, Sparkles } from 'lucide-react'
import { CHAT_MODELS, CHAT_PROVIDERS } from '@/lib/ai/provider-registry'
import { Badge, Panel } from './primitives'
type ProviderStatus = { providers?: { providerId: string; status: string }[]; systemProviders?: Record<string, boolean> }

export function ModelsCatalog() {
  const [search, setSearch] = useState('')
  const [provider, setProvider] = useState('all')
  const [connected, setConnected] = useState<string[]>([])
  useEffect(() => {
    fetch('/api/providers', { cache: 'no-store' }).then(async (response) => {
      if (!response.ok) return
      const data = await response.json() as ProviderStatus
      const personal = (data.providers ?? []).filter((item) => item.status === 'active').map((item) => item.providerId)
      const system = Object.entries(data.systemProviders ?? {}).filter(([, ready]) => ready).map(([id]) => id)
      setConnected(Array.from(new Set([...personal, ...system])))
    }).catch(() => undefined)
  }, [])
  const models = useMemo(() => CHAT_MODELS.filter((model) =>
    (provider === 'all' || model.providerId === provider) &&
    `${model.name} ${model.id}`.toLowerCase().includes(search.toLowerCase()),
  ), [provider, search])
  return <div className="flex flex-col gap-5">
    <Panel title="Find a model" description="Models are listed separately from connection status. Add an API key before using a provider that is not connected.">
      <div className="grid gap-3 p-4 md:grid-cols-[1fr_220px]"><label className="flex items-center gap-2 rounded-xl border border-input px-3"><Search className="size-4 text-muted-foreground" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search models…" className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><select value={provider} onChange={(event) => setProvider(event.target.value)} className="h-10 rounded-xl border border-input bg-background px-3 text-sm"><option value="all">All providers</option>{CHAT_PROVIDERS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
    </Panel>
    <div className="grid gap-4 md:grid-cols-2">{models.map((model) => { const source = CHAT_PROVIDERS.find((item) => item.id === model.providerId); const available = model.status === 'available'; return <article key={model.id} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"><div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary"><Bot className="size-5" /></span><div><h2 className="font-semibold">{model.name}</h2><p className="text-xs text-muted-foreground">{source?.name ?? model.providerId}</p></div></div><Badge tone={!available ? 'highlight' : connected.includes(model.providerId) ? 'primary' : 'neutral'}>{!available ? 'Pending review' : connected.includes(model.providerId) ? 'Provider connected' : 'API key required'}</Badge></div><p className="break-all text-xs text-muted-foreground">{model.id}</p><div className="mt-auto flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{source?.note}</span>{available && <Link href={`/dashboard/chat?model=${encodeURIComponent(model.id)}`} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary">Use model <ArrowUpRight className="size-4" /></Link>}</div></article>})}</div>
    {models.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No matching models.</p>}
    <Panel title="Provider connections" description="Manage the API credentials used by your workspace."><div className="flex items-center justify-between gap-3 p-5"><div className="flex items-center gap-2 text-sm"><Sparkles className="size-4 text-primary" /> Add or manage provider API keys</div><Link href="/dashboard/providers" className="text-sm font-medium text-primary">Open API connections</Link></div></Panel>
  </div>
}
