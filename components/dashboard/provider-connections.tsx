'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Cloud, KeyRound, Link2, Loader2, Trash2, Zap } from 'lucide-react'
import { Badge, Panel, buttonStyles } from './primitives'

type ProviderId = 'google' | 'groq' | 'openrouter' | 'cloudflare'
type Connection = { providerId: ProviderId; maskedKey: string; status: 'active' | 'disabled'; statusReason: string | null; accountId: string | null; createdAt: string }
type SystemProviders = Record<ProviderId, boolean>
const PROVIDERS: { id: ProviderId; name: string; description: string }[] = [
  { id: 'google', name: 'Google Gemini', description: 'Gemini models and Google AI API' },
  { id: 'groq', name: 'Groq', description: 'Fast inference with your Groq API key' },
  { id: 'openrouter', name: 'OpenRouter', description: 'Bring your OpenRouter key and choose its available models' },
  { id: 'cloudflare', name: 'Cloudflare Workers AI', description: 'Connect your Cloudflare account and Workers AI token' },
]

export function ProviderConnections() {
  const [connections, setConnections] = useState<Connection[]>([])
  const [systemProviders, setSystemProviders] = useState<SystemProviders>({ google: false, groq: false, openrouter: false, cloudflare: false })
  const [providerId, setProviderId] = useState<ProviderId>('google')
  const [apiKey, setApiKey] = useState('')
  const [accountId, setAccountId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function load() {
    setLoading(true)
    try {
      const response = await fetch('/api/providers', { cache: 'no-store' })
      const data = await response.json() as { providers?: Connection[]; systemProviders?: SystemProviders; error?: string }
      if (!response.ok) throw new Error(data.error || 'Could not load connections.')
      setConnections(data.providers ?? [])
      setSystemProviders(data.systemProviders ?? { google: false, groq: false, openrouter: false, cloudflare: false })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load connections.')
    } finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])

  async function connect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!apiKey.trim() || saving) return
    setSaving(true); setError(''); setSuccess('')
    try {
      const response = await fetch('/api/providers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerId, apiKey: apiKey.trim(), ...(providerId === 'cloudflare' ? { accountId: accountId.trim() } : {}) }),
      })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || 'Provider connection failed.')
      setApiKey(''); setAccountId('')
      setSuccess('Connection verified and saved securely.')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Provider connection failed.')
    } finally { setSaving(false) }
  }

  async function disconnect(id: ProviderId) {
    setRemoving(id); setError(''); setSuccess('')
    try {
      const response = await fetch('/api/providers', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ providerId: id }) })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || 'Could not disconnect provider.')
      setConnections((items) => items.filter((item) => item.providerId !== id))
      setSuccess('Provider disconnected.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not disconnect provider.')
    } finally { setRemoving(null) }
  }

  return (
    <div className="flex flex-col gap-6">
      <Panel title="Connected AI providers" description="Add an API key for a provider you are authorized to use. KYLOOT verifies each key before saving it.">
        <div className="divide-y divide-border">
          {loading ? <p className="p-5 text-sm text-muted-foreground">Loading providers…</p> :
            PROVIDERS.map((provider) => {
              const connection = connections.find((item) => item.providerId === provider.id)
              const systemReady = systemProviders[provider.id]
              return (
                <div key={provider.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary"><Cloud className="size-5" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{provider.name}</p>
                      {connection ? <Badge tone={connection.status === 'active' ? 'primary' : 'highlight'}>{connection.status === 'active' ? 'Personal key connected' : 'Disabled'}</Badge> : systemReady ? <Badge tone="primary">KYLOOT key available</Badge> : null}
                    </div>
                    <p className="text-sm text-muted-foreground">{connection ? connection.maskedKey : provider.description}</p>
                    {connection?.status === 'disabled' && <p className="mt-1 text-xs text-amber-700">{connection.statusReason === 'quota_exhausted' ? 'Provider token quota exhausted. Replace the key or wait for the provider quota to reset.' : 'Provider key access is invalid. Replace the key to reactivate.'}</p>}
                  </div>
                  {connection && <button type="button" disabled={removing === provider.id} onClick={() => void disconnect(provider.id)} className={buttonStyles.secondary}>{removing === provider.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Disconnect</button>}
                </div>
              )
            })}
        </div>
      </Panel>
      <Panel title="Add API Key" description="Your API key is encrypted on the server and is never sent back to your browser. Provider charges and limits are controlled by your provider account.">
        <form onSubmit={connect} className="flex flex-col gap-4 p-5 md:p-6">
          <label className="flex flex-col gap-2 text-sm font-medium">AI provider
            <select value={providerId} onChange={(event) => setProviderId(event.target.value as ProviderId)} className="h-11 rounded-xl border border-input bg-background px-3 font-normal outline-none focus:border-primary">
              {PROVIDERS.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
            </select>
          </label>
          {providerId === 'cloudflare' && <label className="flex flex-col gap-2 text-sm font-medium">Cloudflare Account ID
            <input value={accountId} onChange={(event) => setAccountId(event.target.value)} placeholder="32-character account ID" maxLength={32} className="h-11 rounded-xl border border-input bg-background px-3 font-normal outline-none focus:border-primary" />
          </label>}
          <label className="flex flex-col gap-2 text-sm font-medium">API Key
            <input type="password" autoComplete="off" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="Enter your provider API key" maxLength={2048} className="h-11 rounded-xl border border-input bg-background px-3 font-normal outline-none focus:border-primary" />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-xs text-muted-foreground"><KeyRound className="size-4" /> Only the masked key is displayed after saving.</p>
            <button type="submit" disabled={!apiKey.trim() || (providerId === 'cloudflare' && accountId.trim().length !== 32) || saving} className={buttonStyles.primary}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />} Verify & add API
            </button>
          </div>
        </form>
      </Panel>
      {success && <p role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm text-primary"><CheckCircle2 className="mr-2 inline size-4" />{success}</p>}
      {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      <p className="text-xs leading-relaxed text-muted-foreground">A connected key does not make the provider free. Your provider may charge for usage. When the provider explicitly reports exhausted credits or quota, KYLOOT marks that connection Disabled until you replace the key or the provider restores its quota.</p>
    </div>
  )
}
