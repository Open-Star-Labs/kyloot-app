'use client'

import { Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { ApiKey } from '@/lib/api/types'
import { formatDate } from '@/lib/format'
import { Badge, buttonStyles, Panel } from './primitives'

const SCOPES: ApiKey['scope'][] = ['Inference only', 'Read only', 'Full access']

function randomSuffix(len: number) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(len))
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

export function ApiKeys({ initialKeys }: { initialKeys: ApiKey[] }) {
  const [keys, setKeys] = useState(initialKeys)
  const [creating, setCreating] = useState(false)
  const [revealed, setRevealed] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = String(form.get('name') ?? '').trim() || 'Untitled key'
    const scope = (String(form.get('scope')) as ApiKey['scope']) || 'Inference only'
    const secret = `arc_live_${randomSuffix(32)}`
    setKeys((k) => [
      { id: `key_${Date.now()}`, name, prefix: secret.slice(0, 13), scope, createdAt: new Date().toISOString().slice(0, 10), lastUsed: null },
      ...k,
    ])
    setRevealed(secret)
    setCreating(false)
  }

  async function copy() {
    if (!revealed) return
    await navigator.clipboard.writeText(revealed)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="flex flex-col gap-6">
      {revealed && (
        <div role="status" className="animate-page-in flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-5">
          <p className="text-sm font-medium">Your new key — copy it now. You won’t be able to see it again.</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg border border-border bg-card px-3 py-2 font-mono text-sm">{revealed}</code>
            <button type="button" onClick={copy} className={buttonStyles.secondary} aria-label="Copy key">
              {copied ? <Check className="size-4 text-primary" /> : <Copy className="size-4" />}
            </button>
          </div>
          <button type="button" onClick={() => setRevealed(null)} className="self-start text-sm text-muted-foreground hover:text-foreground">
            I’ve saved it
          </button>
        </div>
      )}

      <Panel
        title="API keys"
        description="Keys authenticate requests to the Arcline API."
        action={
          !creating && (
            <button type="button" onClick={() => setCreating(true)} className={buttonStyles.primary}>
              <Plus className="size-4" aria-hidden="true" />
              Create key
            </button>
          )
        }
      >
        {creating && (
          <form onSubmit={onCreate} className="animate-page-in grid gap-3 border-b border-border bg-surface px-5 py-4 md:grid-cols-[1fr_200px_auto] md:items-end md:px-6">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Name</span>
              <input
                name="name"
                autoFocus
                maxLength={60}
                placeholder="e.g. Production — mobile"
                className="h-9 rounded-lg border border-input bg-card px-3 outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Scope</span>
              <select name="scope" className="h-9 rounded-lg border border-input bg-card px-3 outline-none focus:border-primary">
                {SCOPES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setCreating(false)} className={buttonStyles.secondary}>
                Cancel
              </button>
              <button type="submit" className={buttonStyles.primary}>
                Create
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="px-5 py-3 font-medium md:px-6">Name</th>
                <th scope="col" className="px-3 py-3 font-medium">Key</th>
                <th scope="col" className="px-3 py-3 font-medium">Scope</th>
                <th scope="col" className="px-3 py-3 font-medium">Created</th>
                <th scope="col" className="px-3 py-3 font-medium">Last used</th>
                <th scope="col" className="px-5 py-3 md:px-6"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {keys.map((k) => (
                <tr key={k.id} className="transition-colors hover:bg-surface">
                  <td className="px-5 py-3.5 md:px-6">
                    <span className="flex items-center gap-2.5 font-medium">
                      <KeyRound className="size-4 text-primary" aria-hidden="true" />
                      {k.name}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 font-mono text-xs text-muted-foreground">{k.prefix}••••••••</td>
                  <td className="px-3 py-3.5">
                    <Badge tone={k.scope === 'Full access' ? 'highlight' : 'primary'}>{k.scope}</Badge>
                  </td>
                  <td className="px-3 py-3.5 text-muted-foreground">{formatDate(k.createdAt)}</td>
                  <td className="px-3 py-3.5 text-muted-foreground">{k.lastUsed ? formatDate(k.lastUsed) : 'Never'}</td>
                  <td className="px-5 py-3.5 text-right md:px-6">
                    <button
                      type="button"
                      onClick={() => setKeys((list) => list.filter((x) => x.id !== k.id))}
                      className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Revoke ${k.name}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {keys.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-muted-foreground">No API keys yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}
