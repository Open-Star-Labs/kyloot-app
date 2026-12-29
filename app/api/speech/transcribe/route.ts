import { getProviderConnection } from '@/lib/server/provider-connections'
import { consumeChatQuota } from '@/lib/server/rate-limit'
import { getMemoryAccount } from '@/lib/server/memory-store'

export const runtime = 'nodejs'
export const maxDuration = 30
const MAX_AUDIO_BYTES = 15 * 1024 * 1024

export async function POST(request: Request) {
  try {
    const { userId } = await getMemoryAccount()
    const form = await request.formData()
    const audio = form.get('audio')
    if (!(audio instanceof File) || audio.size === 0 || audio.size > MAX_AUDIO_BYTES) {
      return Response.json({ error: 'Choose a non-empty audio recording smaller than 15 MB.' }, { status: 400 })
    }
    if (!audio.type.startsWith('audio/')) {
      return Response.json({ error: 'The uploaded recording must be an audio file.' }, { status: 415 })
    }

    const connection = await getProviderConnection(userId, 'groq')
    if (connection?.status === 'disabled') {
      return Response.json({ error: 'Your Groq connection is disabled. Reconnect it to use speech recognition.' }, { status: 409 })
    }
    const apiKey = connection?.apiKey || process.env.GROQ_API_KEY
    if (!apiKey) {
      return Response.json({ error: 'Speech recognition needs an active Groq API connection.' }, { status: 503 })
    }
    const quota = await consumeChatQuota(userId, Boolean(connection))
    if (!quota.allowed) {
      return Response.json({ error: 'Your speech usage limit has been reached. Please wait and try again.' }, { status: 429, headers: { 'Retry-After': String(Math.max(1, quota.retryAfter)) } })
    }

    const payload = new FormData()
    payload.append('file', audio, audio.name || 'kyloot-voice.webm')
    payload.append('model', 'whisper-large-v3-turbo')
    payload.append('response_format', 'json')
    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: payload,
      signal: AbortSignal.timeout(25000),
    })
    if (!response.ok) {
      const status = response.status
      return Response.json({ error: status === 429 ? 'Speech recognition is rate-limited. Please wait and try again.' : 'Speech recognition could not process this recording.' }, { status: status === 429 ? 429 : status === 401 || status === 403 ? 502 : 502 })
    }
    const result = await response.json() as { text?: unknown }
    if (typeof result.text !== 'string' || !result.text.trim()) {
      return Response.json({ error: 'No speech was detected. Please try again.' }, { status: 422 })
    }
    return Response.json({ text: result.text.trim() })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message === 'AUTH_REQUIRED') return Response.json({ error: 'Sign in to use speech recognition.' }, { status: 401 })
    return Response.json({ error: 'Speech recognition is temporarily unavailable.' }, { status: 503 })
  }
}
