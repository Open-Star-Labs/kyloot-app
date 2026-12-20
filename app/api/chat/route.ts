import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from 'ai'
import { DEFAULT_MODEL_ID, MODEL_IDS } from '@/lib/models'

export const maxDuration = 60

const MAX_MESSAGES = 60

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { messages?: UIMessage[]; model?: unknown } | null

  if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
    return Response.json({ error: 'Invalid request' }, { status: 400 })
  }

  const model = typeof body.model === 'string' && MODEL_IDS.includes(body.model) ? body.model : DEFAULT_MODEL_ID

  const result = streamText({
    model,
    system:
      'You are Arcline, a precise and friendly AI assistant inside the Arcline platform. Answer clearly, use Markdown sparingly, and keep responses focused.',
    messages: await convertToModelMessages(body.messages),
  })

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  })
}
