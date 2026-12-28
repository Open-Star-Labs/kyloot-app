import { cookies } from 'next/headers'
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  type UIMessage,
} from 'ai'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'

export const maxDuration = 60

const MAX_MESSAGES = 60
const MAX_MESSAGE_CHARS = 12_000
const MAX_TOTAL_CHARS = 40_000
const SYSTEM_PROMPT =
  'You are KYLOOT, a precise, friendly AI assistant. Answer clearly, help with learning and software development, and keep responses focused. Use Markdown when it improves readability.'

const DEEPSEEK_MODEL = 'deepseek/deepseek-flash'
const AVAILABLE_MODELS: Record<string, string> = {
  'google/gemini-3.8-flash': 'gemini-3.8-flash',
  'google/gemini-3.5-flash-lite': 'gemini-3.5-flash-lite',
  [DEEPSEEK_MODEL]: 'deepseek-flash',
}
const DEFAULT_MODEL = 'google/gemini-3.5-flash-lite'

type GeminiStreamChunk = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> }
    finishReason?: string
  }>
  promptFeedback?: { blockReason?: string }
}

type DeepSeekStreamChunk = {
  choices?: Array<{
    delta?: { content?: string | null }
    finish_reason?: string | null
  }>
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

  try {
    await appwriteRequest('/account', { session })
  } catch {
    return Response.json({ error: 'Your session is invalid. Please sign in again.' }, { status: 401 })
  }

  const body = (await req.json().catch(() => null)) as
    | { messages?: UIMessage[]; model?: unknown }
    | null

  if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > MAX_MESSAGES) {
    return Response.json({ error: 'Invalid chat request.' }, { status: 400 })
  }

  const selectedModel =
    typeof body.model === 'string' && AVAILABLE_MODELS[body.model]
      ? body.model
      : DEFAULT_MODEL
  const providerModel = AVAILABLE_MODELS[selectedModel]
  const isDeepSeek = selectedModel === DEEPSEEK_MODEL
  const apiKey = isDeepSeek ? process.env.DEEPSEEK_API_KEY : process.env.GEMINI_API_KEY

  if (!apiKey) {
    const variableName = isDeepSeek ? 'DEEPSEEK_API_KEY' : 'GEMINI_API_KEY'
    return Response.json(
      { error: 'The selected AI provider is not configured. Add ' + variableName + ' to the Vercel environment.' },
      { status: 503 },
    )
  }

  let totalChars = 0
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = []
  const chatMessages: Array<{ role: 'user' | 'assistant'; content: string }> = []

  for (const message of body.messages.slice(-MAX_MESSAGES)) {
    if (!message || (message.role !== 'user' && message.role !== 'assistant')) continue

    const text = getMessageText(message)
    if (!text || text.length > MAX_MESSAGE_CHARS) continue

    totalChars += text.length
    contents.push({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text }],
    })
    chatMessages.push({
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: text,
    })
  }

  if (!contents.length || !contents.some((message) => message.role === 'user') || totalChars > MAX_TOTAL_CHARS) {
    return Response.json({ error: 'The conversation is empty or too large. Please start a new chat.' }, { status: 400 })
  }

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const messageId = generateId()
      const textId = generateId()
      let hasText = false

      writer.write({ type: 'start', messageId })
      writer.write({ type: 'text-start', id: textId })

      try {
        const response = isDeepSeek
          ? await fetch('https://api.deepseek.com/chat/completions', {
              method: 'POST',
              cache: 'no-store',
              signal: req.signal,
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + apiKey,
              },
              body: JSON.stringify({
                model: providerModel,
                messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...chatMessages],
                temperature: 0.7,
                max_tokens: 2048,
                stream: true,
              }),
            })
          : await fetch(
              'https://generativelanguage.googleapis.com/v1beta/models/' +
                providerModel +
                ':streamGenerateContent?alt=sse',
              {
                method: 'POST',
                cache: 'no-store',
                signal: req.signal,
                headers: {
                  'Content-Type': 'application/json',
                  'x-goog-api-key': apiKey,
                },
                body: JSON.stringify({
                  systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
                  contents,
                  generationConfig: {
                    temperature: 0.7,
                    maxOutputTokens: 2048,
                  },
                }),
              },
            )

        if (!response.ok) {
          const providerErrorBody = await response.text()
          let providerErrorMessage = ''
          try {
            const parsed = JSON.parse(providerErrorBody) as {
              error?: { message?: unknown }
              message?: unknown
            }
            const candidate = parsed.error?.message ?? parsed.message
            if (typeof candidate === 'string') providerErrorMessage = candidate.slice(0, 400)
          } catch {
            providerErrorMessage = providerErrorBody.slice(0, 400)
          }

          console.error('[chat] provider request failed', {
            provider: isDeepSeek ? 'DeepSeek' : 'Gemini',
            status: response.status,
            message: providerErrorMessage || 'No provider error message',
          })
          if (response.status === 400 && isDeepSeek) {
            throw new Error(
              providerErrorMessage
                ? 'DeepSeek rejected the request: ' + providerErrorMessage
                : 'DeepSeek rejected the request (400). Check the model and request format.',
            )
          }
          if (response.status === 429) {
            throw new Error('The AI usage limit has been reached. Please try again later.')
          }
          if (response.status === 401 || response.status === 403) {
            throw new Error('The selected AI provider API key is invalid or does not have access to this model.')
          }
          if (response.status === 402) {
            throw new Error(
              isDeepSeek
                ? 'DeepSeek API has no available balance for this request. Choose Gemini in the model menu to continue; no payment is required to use the configured Gemini provider.'
                : 'The selected AI provider requires an available balance or valid billing setup.',
            )
          }
          throw new Error('The AI service could not complete your request. Please try again.')
        }

        if (!response.body) throw new Error('The AI service returned an empty response.')

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        const processLine = (line: string) => {
          if (!line.startsWith('data:')) return
          const data = line.slice(5).trim()
          if (!data || data === '[DONE]') return

          if (isDeepSeek) {
            const chunk = JSON.parse(data) as DeepSeekStreamChunk
            const delta = chunk.choices?.[0]?.delta?.content ?? ''
            if (typeof delta === 'string' && delta) {
              hasText = true
              writer.write({ type: 'text-delta', id: textId, delta })
            }
            return
          }

          const chunk = JSON.parse(data) as GeminiStreamChunk
          if (chunk.promptFeedback?.blockReason) {
            throw new Error('The request could not be completed. Please rephrase it and try again.')
          }

          const delta = chunk.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? ''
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
          provider: isDeepSeek ? 'DeepSeek' : 'Gemini',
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
