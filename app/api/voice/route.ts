import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'
import { cookies } from 'next/headers'
import {
  getOwnedConversation,
  saveConversationMessage,
} from '@/lib/server/conversation-store'
import { checkChatRateLimit } from '@/lib/server/rate-limit'
import { GEMINI_MODEL_ID } from '@/lib/models'

export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_AUDIO_BYTES = 2.5 * 1024 * 1024
const MAX_VOICE_REQUEST_BYTES = 3.6 * 1024 * 1024
const AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/flac',
])

async function readLimitedBody(request: Request, maxBytes: number): Promise<string | null> {
  const contentLength = request.headers.get('content-length')
  if (contentLength && Number.isFinite(Number(contentLength)) && Number(contentLength) > maxBytes) {
    return null
  }

  const reader = request.body?.getReader()
  if (!reader) return ''

  const chunks: Uint8Array[] = []
  let totalBytes = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue

      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined)
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const bodyBytes = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bodyBytes)
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const fetchSite = request.headers.get('sec-fetch-site')
  if ((origin && origin !== new URL(request.url).origin) || fetchSite === 'cross-site') {
    return Response.json({ error: 'Cross-origin requests are not allowed.' }, { status: 403 })
  }

  const session = (await cookies()).get(SESSION_COOKIE)?.value
  if (!session) return Response.json({ error: 'Authentication required.' }, { status: 401 })

  let account: { $id: string }
  try {
    account = await appwriteRequest<{ $id: string }>('/account', { session })
    if (!account?.$id) throw new Error('ACCOUNT_ID_MISSING')
  } catch {
    return Response.json({ error: 'Your session has expired. Please sign in again.' }, { status: 401 })
  }

  let rateLimit: { allowed: boolean; retryAfter: number }
  try {
    rateLimit = await checkChatRateLimit(account.$id)
  } catch {
    return Response.json({ error: 'Voice chat protection is temporarily unavailable.' }, { status: 503 })
  }
  if (!rateLimit.allowed) {
    return Response.json(
      { error: 'Too many chat requests. Please wait before trying again.' },
      { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfter) } },
    )
  }

  const rawBody = await readLimitedBody(request, MAX_VOICE_REQUEST_BYTES)
  if (rawBody === null) {
    return Response.json({ error: 'The voice message is too large. Please record a shorter message.' }, { status: 413 })
  }

  let body: { conversationId?: unknown; mimeType?: unknown; audioBase64?: unknown }
  try {
    body = JSON.parse(rawBody) as typeof body
  } catch {
    return Response.json({ error: 'Invalid voice message.' }, { status: 400 })
  }

  if (
    typeof body.conversationId !== 'string' ||
    body.conversationId.length > 36 ||
    typeof body.mimeType !== 'string' ||
    typeof body.audioBase64 !== 'string'
  ) {
    return Response.json({ error: 'A valid voice message and conversation are required.' }, { status: 400 })
  }

  const mimeType = body.mimeType.split(';')[0].trim().toLowerCase()
  if (!AUDIO_TYPES.has(mimeType)) {
    return Response.json({ error: 'This audio format is not supported by the voice chat.' }, { status: 415 })
  }

  const encoded = body.audioBase64
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length > Math.ceil(MAX_AUDIO_BYTES * 4 / 3) + 8) {
    return Response.json({ error: 'The voice message is invalid or too large.' }, { status: 413 })
  }
  const audio = Buffer.from(encoded, 'base64')
  if (!audio.length || audio.length > MAX_AUDIO_BYTES) {
    return Response.json({ error: 'The voice message is empty or too large.' }, { status: 413 })
  }

  try {
    await getOwnedConversation(session, account.$id, body.conversationId)
  } catch {
    return Response.json({ error: 'Conversation not found.' }, { status: 404 })
  }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return Response.json({ error: 'Gemini is not configured for this preview.' }, { status: 503 })

  let upstream: Response
  try {
    upstream = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: 'You are KYLOOT, a helpful Persian-first AI assistant. First identify the language actually spoken. Transcribe the audio faithfully in that same original language. Then answer in the same language as the speaker; when the speaker uses Persian, the answer MUST be natural, fluent Persian (فارسی), not English. Never replace a Persian answer with an English brand announcement or a generic English response. Return only the requested structured fields.',
            }],
          },
          contents: [{
            role: 'user',
            parts: [
              { text: 'Transcribe this voice message accurately, then answer what the speaker asked. Do not invent words that are not audible.' },
              { inlineData: { mimeType, data: audio.toString('base64') } },
            ],
          }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                transcript: { type: 'STRING' },
                answer: { type: 'STRING' },
              },
              required: ['transcript', 'answer'],
            },
            maxOutputTokens: 2048,
          },
        }),
        cache: 'no-store',
        signal: request.signal,
      },
    )
  } catch (error) {
    console.error('[KYLOOT] Voice model connection failed', {
      type: error instanceof Error ? error.name : 'unknown_error',
    })
    return Response.json({ error: 'Could not connect to Gemini voice processing. Please try again.' }, { status: 502 })
  }

  if (!upstream.ok) {
    console.error('[KYLOOT] Voice model rejected the request', { status: upstream.status })
    return Response.json({ error: 'Gemini could not process this audio. Please try again with a clearer, shorter recording.' }, { status: 502 })
  }

  const payload = await upstream.json().catch(() => null) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  } | null
  const output = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || ''

  let parsed: { transcript?: string; answer?: string }
  try {
    parsed = JSON.parse(output) as { transcript?: string; answer?: string }
  } catch {
    console.error('[KYLOOT] Voice model returned an invalid structured response')
    return Response.json({ error: 'The voice response could not be understood. Please try again.' }, { status: 502 })
  }

  const transcript = parsed.transcript?.trim().slice(0, 12000) || ''
  const answer = parsed.answer?.trim().slice(0, 12000) || ''
  if (!transcript || !answer) {
    return Response.json({ error: 'No clear speech was detected. Please try recording again.' }, { status: 422 })
  }

  let userMessageId: string
  let assistantMessageId: string
  try {
    userMessageId = await saveConversationMessage(session, account.$id, body.conversationId, 'user', transcript, GEMINI_MODEL_ID)
    assistantMessageId = await saveConversationMessage(session, account.$id, body.conversationId, 'assistant', answer, GEMINI_MODEL_ID)
  } catch {
    return Response.json({ error: 'The voice response was generated, but could not be saved to this conversation.' }, { status: 503 })
  }

  return Response.json({ transcript, response: answer, userMessageId, assistantMessageId })
}
