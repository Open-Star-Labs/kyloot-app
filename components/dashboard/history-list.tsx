'use client'

import { MessageSquareText, Search, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import type { Conversation } from '@/lib/api/types'
import { formatDate } from '@/lib/format'
import { getModel, MODELS } from '@/lib/models'
import { Badge, Panel } from './primitives'

export function HistoryList({ conversations }: { conversations: Conversation[] }) {
  const [items, setItems] = useState(conversations)
  const [query, setQuery] = useState('')
  const [model, setModel] = useState('all')

  const filtered = useMemo(() => {
    const q = query.toLowerCase()
    return items.filter(
      (c) => (model === 'all' || c.modelId === model) && (c.title.toLowerCase().includes(q) || c.preview.toLowerCase().includes(q)),
    )
  }, [items, query, model])

  return (
    <Panel>
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row md:px-6">
        <label className="relative flex-1">
          <span className="sr-only">Search conversations</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations"
            className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
          />
        </label>
        <label>
          <span className="sr-only">Filter by model</span>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary sm:w-52"
          >
            <option value="all">All models</option>
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ul className="divide-y divide-border">
        {filtered.map((c) => (
          <li key={c.id} className="group flex items-center gap-4 px-4 py-4 transition-colors hover:bg-surface md:px-6">
            <span className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary sm:inline-flex">
              <MessageSquareText className="size-4" aria-hidden="true" />
            </span>
            <Link href={`/dashboard/chat?model=${encodeURIComponent(c.modelId)}`} className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-medium">{c.title}</p>
                <Badge>{getModel(c.modelId)?.name}</Badge>
              </div>
              <p className="mt-1 truncate text-sm text-muted-foreground">{c.preview}</p>
            </Link>
            <div className="hidden shrink-0 text-right text-xs text-muted-foreground md:block">
              <p>{formatDate(c.updatedAt)}</p>
              <p>{c.messages} messages</p>
            </div>
            <button
              type="button"
              onClick={() => setItems((list) => list.filter((x) => x.id !== c.id))}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground opacity-100 transition-all hover:bg-destructive/10 hover:text-destructive md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
              aria-label={`Delete ${c.title}`}
            >
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
        {filtered.length === 0 && <li className="px-6 py-12 text-center text-sm text-muted-foreground">No conversations match your search.</li>}
      </ul>
    </Panel>
  )
}
