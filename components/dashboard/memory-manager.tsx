'use client'

import { useEffect, useState } from 'react'
import { Brain, Plus, Trash2 } from 'lucide-react'
import { Panel } from './primitives'

type Memory = { id: string; content: string; source: string; active: boolean; createdAt: string }

export function MemoryManager() {
  const [memories, setMemories] = useState<Memory[]>([])
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    try {
      const response = await fetch('/api/memories', { cache: 'no-store' })
      const data = await response.json() as { memories?: Memory[]; error?: string }
      if (!response.ok) throw new Error(data.error || 'Saved memories could not be loaded.')
      setMemories(data.memories ?? [])
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Saved memories could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  async function addMemory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = content.trim()
    if (!value || saving) return
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: value }),
      })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || 'Memory could not be saved.')
      setContent('')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Memory could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function removeMemory(id: string) {
    setError('')
    try {
      const response = await fetch('/api/memories', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const data = await response.json().catch(() => ({})) as { error?: string }
      if (!response.ok) throw new Error(data.error || 'Memory could not be deleted.')
      setMemories((current) => current.filter((memory) => memory.id !== id))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Memory could not be deleted.')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Panel title="Saved memory" description="Only save details you want KYLOOT to use in future chats. You can remove them at any time.">
        <form onSubmit={addMemory} className="flex flex-col gap-3 p-5 md:p-6">
          <label htmlFor="memory-content" className="text-sm font-medium">Add a memory</label>
          <textarea
            id="memory-content"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="For example: I prefer TypeScript examples with short explanations."
            className="w-full resize-y rounded-xl border border-input bg-card p-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">{content.length}/2,000</span>
            <button type="submit" disabled={!content.trim() || saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">
              <Plus className="size-4" /> {saving ? 'Saving…' : 'Save memory'}
            </button>
          </div>
        </form>
      </Panel>
      <Panel title="Your memories" description="These notes may be included as context in future AI chats.">
        <div className="divide-y divide-border">
          {loading ? <p className="p-6 text-sm text-muted-foreground">Loading memories…</p> :
            memories.length === 0 ? <div className="flex flex-col items-center gap-2 p-8 text-center"><Brain className="size-8 text-muted-foreground" /><p className="text-sm font-medium">No saved memories</p><p className="text-sm text-muted-foreground">Add a note above to personalize future chats.</p></div> :
            memories.map((memory) => (
              <div key={memory.id} className="flex items-start gap-3 p-5">
                <p className="min-w-0 flex-1 whitespace-pre-wrap text-sm leading-6">{memory.content}</p>
                <button type="button" onClick={() => void removeMemory(memory.id)} className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label="Delete memory">
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))
          }
        </div>
      </Panel>
      {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    </div>
  )
}
