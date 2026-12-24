import { cookies } from 'next/headers'
import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from 'ai'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'
import { DEFAULT_MODEL_ID, MODEL_IDS } from '@/lib/models'

export const maxDuration = 60

const MAX_MESSAGES = 60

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

  const body = (await req.json().catch(() => null)) as { messages?: UIMessage[]; model?: unknown } | null

  if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
    return Response.json({ error: 'Invalid request' }, { status: 400 })
  }

  const model = typeof body.model === 'string' && MODEL_IDS.includes(body.model) ? body.model : DEFAULT_MODEL_ID

  const result = streamText({
    model,
    system:
      'You are KYLOOT, a precise and friendly AI assistant inside the KYLOOT workspace. Answer clearly, use Markdown sparingly, and keep responses focused.',
    messages: await convertToModelMessages(body.messages),
  })

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  })
}
