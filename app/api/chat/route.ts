import { cookies } from 'next/headers'
import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from 'ai'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'
import {
  getOwnedConversation,
  saveConversationMessage,
} from '@/lib/server/conversation-store'
import { checkChatRateLimit } from '@/lib/server/rate-limit'
import { DEFAULT_MODEL_ID, MODEL_IDS } from '@/lib/models'

export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_MESSAGES = 60
const MAX_REQUEST_BYTES = 128 * 1024
const MAX_MESSAGE_CHARACTERS = 12_000
const MAX_TOTAL_MESSAGE_CHARACTERS = 60_000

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

export async function POST(req: Request) {
  const origin = req.headers.get('origin')
  const fetchSite = req.headers.get('sec-fetch-site')
  if ((origin && origin !== new URL(req.url).origin) || fetchSite === 'cross-site') {
    return Response.json({ error: 'Cross-origin requests are not allowed.' }, { status: 403 })
  }

  const session = (await cookies()).get(SESSION_COOKIE)?.value
  if (!session) {
    return Response.json({ error: 'Authentication required.' }, { status: 401 })
  }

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
    return Response.json(
      { error: 'Chat protection is not configured or is temporarily unavailable.' },
      { status: 503 },
    )
  }
  if (!rateLimit.allowed) {
    return Response.json(
      { error: 'Too many chat requests. Please wait before trying again.' },
      { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfter) } },
    )
  }

  const rawBody = await readLimitedBody(req, MAX_REQUEST_BYTES)
  if (rawBody === null) {
    return Response.json({ error: 'Request is too large.' }, { status: 413 })
  }

  let body: { messages?: unknown; model?: unknown; conversationId?: unknown } | null = null
  try {
    body = JSON.parse(rawBody) as { messages?: unknown; model?: unknown; conversationId?: unknown }
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 })
  }

  if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
    return Response.json({ error: 'Invalid request.' }, { status: 400 })
  }
  if (typeof body.conversationId !== 'string' || body.conversationId.length > 36) {
    return Response.json({ error: 'A valid conversation is required.' }, { status: 400 })
  }

  let totalCharacters = 0
  for (const item of body.messages) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return Response.json({ error: 'Invalid message.' }, { status: 400 })
    }

    const message = item as { role?: unknown; parts?: unknown }
    if (
      (message.role !== 'user' && message.role !== 'assistant') ||
      !Array.isArray(message.parts) ||
      message.parts.length === 0 ||
      message.parts.length > 64
    ) {
      return Response.json({ error: 'Invalid message.' }, { status: 400 })
    }

    for (const part of message.parts) {
      if (!part || typeof part !== 'object' || Array.isArray(part)) {
        return Response.json({ error: 'Invalid message content.' }, { status: 400 })
      }

      const textPart = part as { type?: unknown; text?: unknown }
      if (textPart.type !== 'text' || typeof textPart.text !== 'string') {
        return Response.json({ error: 'Only text chat messages are supported right now.' }, { status: 400 })
      }
      if (textPart.text.length > MAX_MESSAGE_CHARACTERS) {
        return Response.json({ error: 'A message is too long.' }, { status: 413 })
      }

      totalCharacters += textPart.text.length
      if (totalCharacters > MAX_TOTAL_MESSAGE_CHARACTERS) {
        return Response.json({ error: 'The conversation is too large.' }, { status: 413 })
      }
    }
  }

  const messages = body.messages as UIMessage[]
  const model = typeof body.model === 'string' && MODEL_IDS.includes(body.model) ? body.model : DEFAULT_MODEL_ID

  try {
    await getOwnedConversation(session, account.$id, body.conversationId)
  } catch {
    return Response.json({ error: 'Conversation not found.' }, { status: 404 })
  }

  const latestMessage = messages[messages.length - 1]
  if (latestMessage.role !== 'user') {
    return Response.json({ error: 'The latest message must be from the user.' }, { status: 400 })
  }
  const userText = latestMessage.parts
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('')
  if (!userText.trim()) {
    return Response.json({ error: 'A text message is required.' }, { status: 400 })
  }

  try {
    await saveConversationMessage(session, account.$id, body.conversationId, 'user', userText, model)
  } catch {
    return Response.json(
      { error: 'Conversation storage is not ready. Check Appwrite table create and row permissions.' },
      { status: 503 },
    )
  }

  const result = streamText({
    model,
    maxOutputTokens: 2048,
    system:
      'You are KYLOOT, a precise and friendly AI assistant inside the KYLOOT workspace. Answer clearly, use Markdown sparingly, and keep responses focused.',
    messages: await convertToModelMessages(messages),
    onFinish: async ({ text }) => {
      try {
        await saveConversationMessage(session, account.$id, body.conversationId as string, 'assistant', text, model)
      } catch (error) {
        console.error('[KYLOOT] Assistant message persistence failed', {
          type: error instanceof Error ? error.name : 'unknown_error',
        })
      }
    },
  })

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  })
}
