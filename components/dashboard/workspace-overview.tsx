'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Activity, ArrowUpRight, Brain, Clock3, KeyRound, Layers3, MessageSquare, Plus, Workflow } from 'lucide-react'
import { CHAT_MODELS } from '@/lib/ai/provider-registry'
import { Panel, StatCard, buttonStyles } from './primitives'

type Usage = { totalInputTokens: number; totalOutputTokens: number; totalRequests: number }
type Conversation = { id: string; title: string; updatedAt: string }
type Providers = { providers: { providerId: string; status: string }[] }

export function WorkspaceOverview() {
  const [usage, setUsage] = useState<Usage | null>(null)
  const [history, setHistory] = useState<Conversation[]>([])
  const [providerCount, setProviderCount] = useState(0)
  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetch('/api/usage/tokens', { cache: 'no-store' }).then((r) => r.ok ? r.json() as Promise<Usage> : null).catch(() => null),
      fetch('/api/history', { cache: 'no-store' }).then((r) => r.ok ? r.json() as Promise<{ conversations?: Conversation[] }> : null).catch(() => null),
      fetch('/api/providers', { cache: 'no-store' }).then((r) => r.ok ? r.json() as Promise<Providers> : null).catch(() => null),
    ]).then(([u,h,p]) => { if (cancelled) return; setUsage(u); setHistory(h?.conversations ?? []); setProviderCount(p?.providers?.filter((item) => item.status === 'active').length ?? 0) })
    return () => { cancelled = true }
  }, [])
  const tokens = (usage?.totalInputTokens ?? 0) + (usage?.totalOutputTokens ?? 0)
  return <div className="flex flex-col gap-6">
    <div className="flex flex-wrap gap-3"><Link href="/dashboard/chat" className={buttonStyles.primary}><Plus className="size-4" /> New chat</Link><Link href="/dashboard/providers" className={buttonStyles.secondary}><KeyRound className="size-4" /> Add API key</Link></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Saved conversations" value={String(history.length)} icon={MessageSquare} /><StatCard label="Connected personal APIs" value={String(providerCount)} icon={Workflow} /><StatCard label="Recorded tokens" value={tokens.toLocaleString()} icon={Activity} /><StatCard label="Available model entries" value={String(CHAT_MODELS.filter((model) => model.status === 'available').length)} icon={Layers3} /></div>
    <div className="grid gap-5 lg:grid-cols-2"><Panel title="Quick access" description="Jump to the main parts of your workspace."><div className="divide-y divide-border">{[{href:'/dashboard/history',label:'Chat history',detail:'Continue a previous conversation',icon:Clock3},{href:'/dashboard/models',label:'Model library',detail:'Browse the models listed in KYLOOT',icon:Layers3},{href:'/dashboard/usage',label:'Token usage',detail:'Review token consumption and charts',icon:Activity},{href:'/dashboard/providers',label:'API connections',detail:'Add or manage your provider API keys',icon:KeyRound},{href:'/dashboard/memory',label:'Memory',detail:'Manage saved context for your chats',icon:Brain}].map((item) => <Link key={item.href} href={item.href} className="flex items-center gap-3 p-4 hover:bg-accent/50"><item.icon className="size-4 text-primary" /><span className="min-w-0 flex-1"><span className="block text-sm font-medium">{item.label}</span><span className="block text-xs text-muted-foreground">{item.detail}</span></span><ArrowUpRight className="size-4 text-muted-foreground" /></Link>)}</div></Panel>
      <Panel title="Recent conversations" description="Your latest saved chats."><div className="divide-y divide-border">{history.slice(0,6).map((item) => <Link key={item.id} href={`/dashboard/chat?conversation=${encodeURIComponent(item.id)}`} className="flex items-center gap-3 p-4 hover:bg-accent/50"><MessageSquare className="size-4 text-primary" /><span className="min-w-0 flex-1 truncate text-sm font-medium">{item.title}</span><span className="text-xs text-muted-foreground">{new Date(item.updatedAt).toLocaleDateString()}</span></Link>)}{history.length === 0 && <p className="p-6 text-sm text-muted-foreground">Your saved conversations will appear here.</p>}</div></Panel>
    </div>
  </div>
}
