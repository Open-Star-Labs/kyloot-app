import { cookies } from 'next/headers'
import { createUIMessageStream, createUIMessageStreamResponse, type UIMessage } from 'ai'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'
import {
  getOwnedConversation,
  saveConversationMessage,
} from '@/lib/server/conversation-store'
import { checkChatRateLimit } from '@/lib/server/rate-limit'
import { GEMINI_MODEL_ID } from '@/lib/models'
import { appwriteStorageUrl } from '@/lib/server/user-files'

export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_MESSAGES = 60
const MAX_REQUEST_BYTES = 128 * 1024
const MAX_IMAGE_ATTACHMENTS = 4
const MAX_TOTAL_IMAGE_BYTES = 8 * 1024 * 1024
const MAX_MESSAGE_CHARACTERS = 12_000
const MAX_TOTAL_MESSAGE_CHARACTERS = 60_000
const GEMINI_MODEL = 'gemini-3.5-flash-lite'
const GEMINI_SYSTEM_PROMPT =
  'You are KYLOOT, a precise and friendly AI assistant inside the KYLOOT workspace. LANGUAGE RULE: Reply in the same language as the latest user message. If the user writes in Persian, answer naturally and completely in Persian (فارسی); do not switch to English unless asked. Keep product names and code identifiers unchanged when needed. Answer clearly, use Markdown sparingly, and keep responses focused.'

async function loadOwnedImageParts(session: string, fileIds: string[]) {
  const parts: Array<{ inlineData: { mimeType: string; data: string } }> = []
  let totalBytes = 0

  for (const fileId of fileIds) {
    const { url, projectId } = appwriteStorageUrl(`/${encodeURIComponent(fileId)}`)
    const headers = {
      'X-Appwrite-Project': projectId,
      'X-Appwrite-Session': session,
    }
    const metadataResponse = await fetch(url, { headers, cache: 'no-store' })
    if (!metadataResponse.ok) throw new Error('ATTACHMENT_NOT_FOUND')
    const metadata = await metadataResponse.json() as { $id?: string; mimeType?: string; sizeOriginal?: number }
    const mimeType = (metadata.mimeType || '').toLowerCase()
    if (metadata.$id !== fileId || !['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) {
      throw new Error('UNSUPPORTED_ATTACHMENT')
    }
    if (!metadata.sizeOriginal || metadata.sizeOriginal > 4 * 1024 * 1024) {
      throw new Error('ATTACHMENT_TOO_LARGE')
    }

    const downloadResponse = await fetch(`${url}/download`, { headers, cache: 'no-store' })
    if (!downloadResponse.ok) throw new Error('ATTACHMENT_NOT_FOUND')
    const bytes = new Uint8Array(await downloadResponse.arrayBuffer())
    totalBytes += bytes.byteLength
    if (bytes.byteLength !== metadata.sizeOriginal || totalBytes > MAX_TOTAL_IMAGE_BYTES) {
      throw new Error('ATTACHMENT_TOO_LARGE')
    }
    parts.push({ inlineData: { mimeType, data: Buffer.from(bytes).toString('base64') } })
  }

  return parts
}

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

  let body: { messages?: unknown; model?: unknown; conversationId?: unknown; fileIds?: unknown } | null = null
  try {
    body = JSON.parse(rawBody) as { messages?: unknown; model?: unknown; conversationId?: unknown; fileIds?: unknown }
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 })
  }

  if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
    return Response.json({ error: 'Invalid request.' }, { status: 400 })
  }
  if (typeof body.conversationId !== 'string' || body.conversationId.length > 36) {
    return Response.json({ error: 'A valid conversation is required.' }, { status: 400 })
  }
  if (body.model !== GEMINI_MODEL_ID) {
    return Response.json({ error: 'Only Gemini is enabled in this experimental preview.' }, { status: 400 })
  }

  const fileIds = body.fileIds === undefined ? [] : body.fileIds
  if (
    !Array.isArray(fileIds) ||
    fileIds.length > MAX_IMAGE_ATTACHMENTS ||
    fileIds.some((id) => typeof id !== 'string' || !/^[A-Za-z0-9._-]{1,36}$/.test(id))
  ) {
    return Response.json({ error: 'Choose up to four valid image attachments.' }, { status: 400 })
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
  try {
    await getOwnedConversation(session, account.$id, body.conversationId)
  } catch {
    return Response.json({ error: 'Conversation not found.' }, { status: 404 })
  }

  let imageParts: Array<{ inlineData: { mimeType: string; data: string } }> = []
  try {
    imageParts = await loadOwnedImageParts(session, fileIds as string[])
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    const status = code === 'UNSUPPORTED_ATTACHMENT' ? 415 : code === 'ATTACHMENT_TOO_LARGE' ? 413 : 404
    const message = code === 'UNSUPPORTED_ATTACHMENT'
      ? 'Only PNG, JPG, and WebP images can be analyzed in chat right now.'
      : code === 'ATTACHMENT_TOO_LARGE'
        ? 'The attached images exceed the supported size limit.'
        : 'An attached image could not be accessed. Please upload it again.'
    return Response.json({ error: message }, { status })
  }

  const latestMessage = messages[messages.length - 1]
  const isRegeneration = latestMessage.role === 'assistant'
  const promptMessages = isRegeneration ? messages.slice(0, -1) : messages
  const latestPrompt = promptMessages[promptMessages.length - 1]
  if (!latestPrompt || latestPrompt.role !== 'user') {
    return Response.json({ error: 'The latest prompt must be a user message.' }, { status: 400 })
  }
  const userText = latestPrompt.parts
    .map((part) => part.type === 'text' ? part.text : '')
    .join('')
  if (!userText.trim()) {
    return Response.json({ error: 'A text message is required.' }, { status: 400 })
  }

  if (!isRegeneration) {
    try {
      await saveConversationMessage(session, account.$id, body.conversationId, 'user', userText, GEMINI_MODEL_ID, fileIds as string[])
    } catch {
      return Response.json(
        { error: 'Conversation storage is not ready. Check Appwrite table create and row permissions.' },
        { status: 503 },
      )
    }
  }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    return Response.json({ error: 'Gemini is not configured for this preview.' }, { status: 503 })
  }

  const contents = promptMessages.map((message, index) => ({
    role: message.role === 'assistant' ? 'model' : 'user',
    parts: [
      ...message.parts.flatMap((part) =>
        part.type === 'text' ? [{ text: part.text }] : [],
      ),
      ...(index === promptMessages.length - 1 ? imageParts : []),
    ],
  }))

  let geminiResponse: Response
  try {
    geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: GEMINI_SYSTEM_PROMPT }] },
          contents,
          generationConfig: { maxOutputTokens: 2048 },
        }),
        cache: 'no-store',
        signal: req.signal,
      },
    )
  } catch (error) {
    console.error('[KYLOOT] Gemini connection failed', {
      type: error instanceof Error ? error.name : 'unknown_error',
    })
    return Response.json({ error: 'Could not connect to Gemini. Please try again.' }, { status: 502 })
  }

  if (!geminiResponse.ok || !geminiResponse.body) {
    const errorDetails = await geminiResponse.text().catch(() => '')
    console.error('[KYLOOT] Gemini API rejected the request', {
      status: geminiResponse.status,
      message: errorDetails.slice(0, 500),
    })
    return Response.json(
      { error: 'Gemini could not accept the request. Check the preview API key and try again.' },
      { status: 502 },
    )
  }

  const stream = createUIMessageStream({
    originalMessages: messages,
    execute: async ({ writer }) => {
      writer.write({ type: 'start' })
      const textId = crypto.randomUUID()
      writer.write({ type: 'text-start', id: textId })

      const reader = geminiResponse.body!.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let fullText = ''

      const processLine = (line: string) => {
        if (!line.startsWith('data:')) return
        const data = line.slice(5).trim()
        if (!data || data === '[DONE]') return

        let event: {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
        }
        try {
          event = JSON.parse(data)
        } catch {
          return
        }

        const parts = event.candidates?.[0]?.content?.parts ?? []
        for (const part of parts) {
          if (typeof part.text !== 'string' || !part.text) continue
          fullText += part.text
          writer.write({ type: 'text-delta', id: textId, delta: part.text })
        }
      }

      try {
        while (true) {
          const { done, value } = await reader.read()
          buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done })
          const lines = buffer.split(/\r?\n/)
          buffer = lines.pop() ?? ''
          for (const line of lines) processLine(line)
          if (done) break
        }
        if (buffer.trim()) processLine(buffer)
      } finally {
        reader.releaseLock()
      }

      writer.write({ type: 'text-end', id: textId })
      if (!fullText.trim()) throw new Error('Gemini returned an empty response.')

      try {
        await saveConversationMessage(
          session,
          account.$id,
          body.conversationId as string,
          'assistant',
          fullText,
          GEMINI_MODEL_ID,
        )
      } catch (error) {
        console.error('[KYLOOT] Assistant message persistence failed', {
          type: error instanceof Error ? error.name : 'unknown_error',
        })
      }

      writer.setOutcome({ status: 'completed' })
    },
    onError: () => 'Gemini could not complete the response. Please try again.',
  })

  return createUIMessageStreamResponse({ stream })
}
