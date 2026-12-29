'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Clock3, MessageSquare, Plus, Search, Trash2 } from 'lucide-react'
import { Panel, buttonStyles } from './primitives'

type Conversation = { id: string; title: string; modelId: string; createdAt: string; updatedAt: string }

export function HistoryList() {
  const [items, setItems] = useState<Conversation[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  async function load() {
    setLoading(true); setError('')
    try {
      const response = await fetch('/api/history', { cache: 'no-store' })
      const data = await response.json() as { conversations?: Conversation[]; error?: string }
      if (!response.ok) throw new Error(data.error || 'Could not load history.')
      setItems(data.conversations ?? [])
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load history.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])
  async function remove(id: string) {
    if (!window.confirm('Delete this conversation and its messages?')) return
    const response = await fetch(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (!response.ok) { setError('Could not delete this conversation.'); return }
    setItems((current) => current.filter((item) => item.id !== id))
  }
  const visible = items.filter((item) => item.title.toLowerCase().includes(search.toLowerCase()))
  return <Panel title="Saved conversations" description="Only your own conversations are shown." action={<Link href="/dashboard/chat" className={buttonStyles.primary}><Plus className="size-4" /> New chat</Link>}>
    <div className="border-b border-border p-4"><label className="flex items-center gap-2 rounded-xl border border-input px-3"><Search className="size-4 text-muted-foreground" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search conversations…" className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" /></label></div>
    {loading ? <p className="p-6 text-sm text-muted-foreground">Loading history…</p> : error ? <p role="alert" className="p-6 text-sm text-destructive">{error}</p> : visible.length === 0 ? <div className="flex flex-col items-center gap-3 p-10 text-center"><MessageSquare className="size-8 text-muted-foreground" /><p className="font-medium">No conversations found</p><p className="text-sm text-muted-foreground">Your chats will appear here after you start a conversation.</p></div> :
      <div className="divide-y divide-border">{visible.map((item) => <div key={item.id} className="flex items-center gap-3 p-4"><div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary"><MessageSquare className="size-4" /></div><Link href={`/dashboard/chat?conversation=${encodeURIComponent(item.id)}`} className="min-w-0 flex-1"><p className="truncate text-sm font-medium hover:text-primary">{item.title}</p><p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Clock3 className="size-3" />{new Date(item.updatedAt).toLocaleString()}</p></Link><button type="button" onClick={() => void remove(item.id)} className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-destructive" aria-label="Delete conversation"><Trash2 className="size-4" /></button></div>)}</div>}
  </Panel>
}
