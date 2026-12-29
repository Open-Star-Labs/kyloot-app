import { NextResponse } from 'next/server'
import { getMemoryAccount } from '@/lib/server/memory-store'
import { deleteProviderConnection, listProviderConnections, saveProviderConnection, type ProviderId } from '@/lib/server/provider-connections'

export const runtime = 'nodejs'
const PROVIDERS: ProviderId[] = ['google', 'groq', 'openrouter', 'cloudflare']

async function validateProviderKey(providerId: ProviderId, apiKey: string, accountId?: string) {
  let url = ''
  let headers: Record<string, string> = {}
  if (providerId === 'google') {
    url = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1'
    headers = { 'x-goog-api-key': apiKey }
  } else if (providerId === 'groq') {
    url = 'https://api.groq.com/openai/v1/models'
    headers = { Authorization: `Bearer ${apiKey}` }
  } else if (providerId === 'openrouter') {
    url = 'https://openrouter.ai/api/v1/key'
    headers = { Authorization: `Bearer ${apiKey}` }
  } else {
    if (!accountId || !/^[a-f0-9]{32}$/i.test(accountId)) return { ok: false, message: 'Enter the 32-character Cloudflare Account ID.' }
    url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/models/search?per_page=1`
    headers = { Authorization: `Bearer ${apiKey}` }
  }
  try {
    const response = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(12000) })
    if (response.ok) return { ok: true as const }
    if (response.status === 401 || response.status === 403) return { ok: false as const, message: 'The API key is invalid or does not have permission for this provider.' }
    return { ok: false as const, message: `Provider validation failed (HTTP ${response.status}). Check the key and account permissions.` }
  } catch {
    return { ok: false as const, message: 'Could not reach the provider. Try again later.' }
  }
}

export async function GET() {
  try {
    const { userId } = await getMemoryAccount()
    return NextResponse.json({
      providers: await listProviderConnections(userId),
      systemProviders: {
        google: Boolean(process.env.GEMINI_API_KEY),
        groq: Boolean(process.env.GROQ_API_KEY),
        openrouter: Boolean(process.env.OPENROUTER_API_KEY),
        cloudflare: Boolean(process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID),
      },
    })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : 'Provider connections are unavailable.' }, { status })
  }
}

export async function POST(request: Request) {
  try {
    const { userId } = await getMemoryAccount()
    const body = await request.json().catch(() => null) as { providerId?: unknown; apiKey?: unknown; accountId?: unknown } | null
    if (!body || typeof body.providerId !== 'string' || !PROVIDERS.includes(body.providerId as ProviderId) ||
        typeof body.apiKey !== 'string' || body.apiKey.trim().length < 12 || body.apiKey.length > 2048) {
      return NextResponse.json({ error: 'Choose a supported provider and enter a valid API key.' }, { status: 400 })
    }
    const providerId = body.providerId as ProviderId
    const accountId = typeof body.accountId === 'string' ? body.accountId.trim() : undefined
    const validation = await validateProviderKey(providerId, body.apiKey.trim(), accountId)
    if (!validation.ok) return NextResponse.json({ error: validation.message }, { status: 422 })
    await saveProviderConnection(userId, providerId, body.apiKey.trim(), accountId)
    return NextResponse.json({ connected: true, providerId }, { status: 201 })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : 'Could not save this provider connection securely.' }, { status })
  }
}

export async function DELETE(request: Request) {
  try {
    const { userId } = await getMemoryAccount()
    const body = await request.json().catch(() => null) as { providerId?: unknown } | null
    if (!body || typeof body.providerId !== 'string' || !PROVIDERS.includes(body.providerId as ProviderId)) {
      return NextResponse.json({ error: 'Invalid provider.' }, { status: 400 })
    }
    await deleteProviderConnection(userId, body.providerId as ProviderId)
    return NextResponse.json({ disconnected: true })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : 'Could not remove this provider connection.' }, { status })
  }
}
