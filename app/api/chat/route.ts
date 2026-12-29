import { cookies } from 'next/headers'
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  type UIMessage,
} from 'ai'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'
import { DEFAULT_CHAT_MODEL_ID, getReadyChatModel } from '@/lib/ai/provider-registry'
import { consumeChatQuota } from '@/lib/server/rate-limit'
import { loadActiveMemoryContext } from '@/lib/server/memory-store'

export const maxDuration = 60

const MAX_MESSAGES = 60
const MAX_MESSAGE_CHARS = 12_000
const MAX_TOTAL_CHARS = 40_000
const MAX_REQUEST_BYTES = 1_000_000
const SYSTEM_PROMPT =
  'You are KYLOOT, a precise, friendly AI assistant. Answer clearly, help with learning and software development, and keep responses focused. Use Markdown when it improves readability.'


type GeminiStreamChunk = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> }
    finishReason?: string
  }>
  promptFeedback?: { blockReason?: string }
}

type OpenAIStreamChunk = {
  choices?: Array<{ delta?: { content?: string | null } }>
  error?: { code?: number | string }
}

type ProviderMessage = { role: 'user' | 'assistant'; text: string }

const PROVIDERS = {
  google: { label: 'Gemini', envKey: 'GEMINI_API_KEY' },
  deepseek: { label: 'DeepSeek', envKey: 'DEEPSEEK_API_KEY' },
  groq: { label: 'Groq', envKey: 'GROQ_API_KEY' },
  openrouter: { label: 'OpenRouter', envKey: 'OPENROUTER_API_KEY' },
  cloudflare: { label: 'Cloudflare Workers AI', envKey: 'CLOUDFLARE_API_TOKEN' },
} as const

type ProviderId = keyof typeof PROVIDERS

function isProviderId(id: string): id is ProviderId {
  return Object.hasOwn(PROVIDERS, id)
}

function buildRequest(
  provider: ProviderId,
  model: string,
  apiKey: string,
  messages: ProviderMessage[],
  systemPrompt: string,
): { url: string; headers: Record<string, string>; body: unknown } {
  if (provider === 'google') {
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: messages.map((message) => ({
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: message.text }],
        })),
        // Thinking models count reasoning against this limit.
        generationConfig: { temperature: 0.7, maxOutputTokens: 8192 },
      },
    }
  }

  // DeepSeek, Groq, OpenRouter and Cloudflare share the OpenAI chat completions format.
  return {
    url: {
      deepseek: 'https://api.deepseek.com/chat/completions',
      groq: 'https://api.groq.com/openai/v1/chat/completions',
      openrouter: 'https://openrouter.ai/api/v1/chat/completions',
      cloudflare: `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions`,
    }[provider],
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: {
      model,
      stream: true,
      temperature: 0.7,
      // Reasoning models spend part of this budget before the visible answer.
      max_tokens: 4096,
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages.map((message) => ({ role: message.role, content: message.text })),
      ],
    },
  }
}

function readDelta(provider: ProviderId, data: string) {
  if (provider === 'google') {
    const chunk = JSON.parse(data) as GeminiStreamChunk
    if (chunk.promptFeedback?.blockReason) {
      throw new Error('The request could not be completed. Please rephrase it and try again.')
    }
    return chunk.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? ''
  }

  const chunk = JSON.parse(data) as OpenAIStreamChunk
  if (chunk.error) {
    throw new Error('The AI service could not complete your request. Please try again.')
  }
  return chunk.choices?.[0]?.delta?.content ?? ''
}

function getMessageText(message: UIMessage) {
  return message.parts
    .flatMap((part) => (part.type === 'text' ? [part.text] : []))
    .join('\n')
    .trim()
}

export async function POST(req: Request) {
  const session = (await cookies()).get(SESSION_COOKIE)?.value
  if (!session) {
    return Response.json({ error: 'Your session has expired. Please sign in again.' }, { status: 401 })
  }

  let account: { $id: string }
  try {
    account = await appwriteRequest<{ $id: string }>('/account', { session })
    if (!account?.$id) throw new Error('ACCOUNT_ID_MISSING')
  } catch {
    return Response.json({ error: 'Your session is invalid. Please sign in again.' }, { status: 401 })
  }

  const contentLength = Number(req.headers.get('content-length') ?? 0)
  if (contentLength > MAX_REQUEST_BYTES) {
    return Response.json({ error: 'The chat request is too large.' }, { status: 413 })
  }

  const body = (await req.json().catch(() => null)) as
    | { messages?: unknown[]; model?: unknown }
    | null

  if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
    return Response.json({ error: 'Invalid chat request.' }, { status: 400 })
  }

  const hasValidMessageShape = body.messages.every((message) => {
    if (!message || typeof message !== 'object') return false
    const candidate = message as { role?: unknown; parts?: unknown }
    if (candidate.role !== 'user' && candidate.role !== 'assistant') return false
    if (!Array.isArray(candidate.parts)) return false
    return candidate.parts.every((part) => {
      if (!part || typeof part !== 'object') return false
      const item = part as { type?: unknown; text?: unknown }
      return item.type !== 'text' || typeof item.text === 'string'
    })
  })

  if (!hasValidMessageShape) {
    return Response.json({ error: 'One or more chat messages are malformed.' }, { status: 400 })
  }

  const requestedModel = typeof body.model === 'string' ? body.model : DEFAULT_CHAT_MODEL_ID
  const modelConfig = getReadyChatModel(requestedModel)

  if (!modelConfig || !isProviderId(modelConfig.providerId)) {
    return Response.json(
      { error: 'This model is not enabled yet. Choose an available model.' },
      { status: 400 },
    )
  }

  const providerModel = modelConfig.apiModel
  const providerId: ProviderId = modelConfig.providerId
  const provider = PROVIDERS[providerId]

  const apiKey = process.env[provider.envKey]
  if (!apiKey || (providerId === 'cloudflare' && !process.env.CLOUDFLARE_ACCOUNT_ID)) {
    return Response.json(
      { error: `${provider.label} is not configured for this deployment. Add ${providerId === 'cloudflare' ? 'CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN' : provider.envKey} to the Vercel environment.` },
      { status: 503 },
    )
  }

  let totalChars = 0
  const contents: ProviderMessage[] = []

  for (const message of body.messages as UIMessage[]) {
    const text = getMessageText(message)
    if (!text) continue
    if (text.length > MAX_MESSAGE_CHARS) {
      return Response.json({ error: 'A message is too long. Please shorten it and try again.' }, { status: 400 })
    }

    totalChars += text.length
    if (totalChars > MAX_TOTAL_CHARS) {
      return Response.json({ error: 'The conversation is too large. Please start a new chat.' }, { status: 400 })
    }
    contents.push({ role: message.role === 'assistant' ? 'assistant' : 'user', text })
  }

  if (!contents.length || !contents.some((message) => message.role === 'user') || totalChars > MAX_TOTAL_CHARS) {
    return Response.json({ error: 'The conversation is empty or too large. Please start a new chat.' }, { status: 400 })
  }

  let quota
  try {
    quota = await consumeChatQuota(account.$id)
  } catch {
    return Response.json({ error: 'Free usage protection is temporarily unavailable. Please try again shortly.' }, { status: 503 })
  }
  if (!quota.allowed) {
    const waitSeconds = Math.max(1, quota.retryAfter)
    return Response.json(
      {
        error: quota.dayUsed > quota.perDay
          ? 'Your daily free quota is used up. Please wait until the daily reset.'
          : 'You are sending messages too quickly. Please wait before trying again.',
        quota: { dailyUsed: quota.dayUsed, dailyLimit: quota.perDay, minuteUsed: quota.minuteUsed, minuteLimit: quota.perMinute, resetsAt: quota.resetsAt },
      },
      { status: 429, headers: { 'Retry-After': String(waitSeconds), 'X-KYLOOT-Quota-Reset': quota.resetsAt } },
    )
  }

  let memoryContext: string[] = []
  try {
    memoryContext = await loadActiveMemoryContext(session, account.$id)
  } catch (error) {
    console.warn('[chat] saved memory unavailable; continuing without memory')
  }
  const systemPrompt = memoryContext.length
    ? `${SYSTEM_PROMPT}\n\nUser-approved saved memories (use only when relevant; do not infer additional personal facts):\n- ${memoryContext.join('\n- ')}`
    : SYSTEM_PROMPT

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const messageId = generateId()
      const textId = generateId()
      let hasText = false

      writer.write({ type: 'start', messageId })
      writer.write({ type: 'text-start', id: textId })

      try {
        const request = buildRequest(providerId, providerModel, apiKey, contents, systemPrompt)
        const response = await fetch(request.url, {
          method: 'POST',
          cache: 'no-store',
          signal: req.signal,
          headers: request.headers,
          body: JSON.stringify(request.body),
        })

        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as
            | { error?: { status?: string } }
            | null
          console.error('[chat] provider request failed', {
            provider: providerId,
            status: response.status,
            providerStatus: payload?.error?.status ?? 'unknown',
          })
          if (response.status === 429) throw new Error('The AI usage limit has been reached. Please try again later.')
          if (response.status === 401 || response.status === 403) {
            throw new Error(`The ${provider.label} API key is invalid or does not have access to this model.`)
          }
          if (response.status === 402) {
            throw new Error(`${provider.label} has no available balance. Choose another model.`)
          }
          throw new Error(`${provider.label} could not complete the request (error ${response.status}). Try another model.`)
        }

        if (!response.body) throw new Error('The AI service returned an empty response.')

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        const processLine = (line: string) => {
          if (!line.startsWith('data:')) return
          const data = line.slice(5).trim()
          if (!data || data === '[DONE]') return

          const delta = readDelta(providerId, data)
          if (delta) {
            hasText = true
            writer.write({ type: 'text-delta', id: textId, delta })
          }
        }

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split(/\r?\n/)
          buffer = lines.pop() ?? ''
          for (const line of lines) processLine(line)
        }

        buffer += decoder.decode()
        if (buffer.trim()) processLine(buffer)

        if (!hasText) throw new Error('The AI model returned an empty response. Please try again.')
        writer.write({ type: 'text-end', id: textId })
        writer.setOutcome({ status: 'completed' })
      } catch (error) {
        if (req.signal.aborted) {
          writer.write({ type: 'text-end', id: textId })
          writer.setOutcome({ status: 'aborted' })
          return
        }

        const message =
          error instanceof Error
            ? error.message
            : 'The AI service could not complete your request. Please try again.'
        console.error('[chat] response stream failed', {
          errorName: error instanceof Error ? error.name : 'UnknownError',
        })
        writer.write({ type: 'text-delta', id: textId, delta: message })
        writer.write({ type: 'text-end', id: textId })
        writer.setOutcome({ status: 'failed', error })
      }
    },
    onError: () => 'The AI service could not complete your request. Please try again.',
  })

  return createUIMessageStreamResponse({ stream })
}
