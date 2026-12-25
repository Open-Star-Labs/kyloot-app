import { cookies } from 'next/headers'
import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from 'ai'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'
import { DEFAULT_MODEL_ID, MODEL_IDS } from '@/lib/models'

export const maxDuration = 60

const MAX_MESSAGES = 60
const MAX_REQUEST_CHARACTERS = 128 * 1024
const MAX_MESSAGE_CHARACTERS = 12_000
const MAX_TOTAL_MESSAGE_CHARACTERS = 60_000

export async function POST(req: Request) {
  const session = (await cookies()).get(SESSION_COOKIE)?.value
  if (!session) {
    return Response.json({ error: 'Authentication required.' }, { status: 401 })
  }

  try {
    await appwriteRequest('/account', { session })
  } catch {
    return Response.json({ error: 'Your session has expired. Please sign in again.' }, { status: 401 })
  }

  const rawBody = await req.text()
  if (rawBody.length > MAX_REQUEST_CHARACTERS) {
    return Response.json({ error: 'Request is too large.' }, { status: 413 })
  }

  let body: { messages?: unknown; model?: unknown } | null = null
  try {
    body = JSON.parse(rawBody) as { messages?: unknown; model?: unknown }
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 })
  }

  if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
    return Response.json({ error: 'Invalid request.' }, { status: 400 })
  }

  let totalCharacters = 0
  for (const item of body.messages) {
    if (!item || typeof item !== 'object') {
      return Response.json({ error: 'Invalid message.' }, { status: 400 })
    }

    const message = item as { role?: unknown; parts?: unknown }
    if ((message.role !== 'user' && message.role !== 'assistant') || !Array.isArray(message.parts)) {
      return Response.json({ error: 'Invalid message.' }, { status: 400 })
    }

    for (const part of message.parts) {
      if (!part || typeof part !== 'object') {
        return Response.json({ error: 'Invalid message content.' }, { status: 400 })
      }
      const textPart = part as { type?: unknown; text?: unknown }
      if (textPart.type === 'text') {
        if (typeof textPart.text !== 'string') {
          return Response.json({ error: 'Invalid message content.' }, { status: 400 })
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
  }

  const messages = body.messages as UIMessage[]
  const model = typeof body.model === 'string' && MODEL_IDS.includes(body.model) ? body.model : DEFAULT_MODEL_ID

  const result = streamText({
    model,
    system:
      'You are KYLOOT, a precise and friendly AI assistant inside the KYLOOT workspace. Answer clearly, use Markdown sparingly, and keep responses focused.',
    messages: await convertToModelMessages(messages),
  })

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  })
}
