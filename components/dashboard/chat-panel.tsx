'use client'

import { useChat } from '@ai-sdk/react'
import { ArrowUp, RotateCcw, Sparkles, Square } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { LogoMark } from '@/components/logo'
import { cn } from '@/lib/utils'
import { CHAT_MODELS, DEFAULT_CHAT_MODEL_ID, getReadyChatModel } from '@/lib/ai/provider-registry'

const SUGGESTIONS = [
  'Help me plan a new software feature',
  'Explain retrieval-augmented generation in 3 sentences',
  'Write a TypeScript function to debounce API calls',
  'Compare two approaches for building an AI assistant',
]

export function ChatPanel({ initialModel, initialConversationId }: { initialModel?: string; initialConversationId?: string }) {
  const [model, setModel] = useState(
    getReadyChatModel(initialModel) ? initialModel! : DEFAULT_CHAT_MODEL_ID,
  )
  const [input, setInput] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(initialConversationId ?? null)
  const [historyLoading, setHistoryLoading] = useState(Boolean(initialConversationId))
  const [quota, setQuota] = useState<{ dayUsed: number; perDay: number } | null>(null)
  const [personalProviders, setPersonalProviders] = useState<string[]>([])
  const { messages, sendMessage, status, stop, error, regenerate, setMessages } = useChat()
  const scrollRef = useRef<HTMLDivElement>(null)
  const busy = status === 'submitted' || status === 'streaming'
  const selectedModel = getReadyChatModel(model)
  const modelName = selectedModel?.name ?? 'Gemini 3.5 Flash-Lite'
  const usesPersonalKey = selectedModel ? personalProviders.includes(selectedModel.providerId) : false

  useEffect(() => {
    if (!initialConversationId) return
    let cancelled = false
    fetch(`/api/history/${encodeURIComponent(initialConversationId)}`, { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json() as { conversation?: { modelId: string; messages: { id: string; role: 'user' | 'assistant'; content: string }[] }; error?: string }
        if (!response.ok || !data.conversation) throw new Error(data.error || 'Could not load conversation.')
        if (cancelled) return
        setModel(getReadyChatModel(data.conversation.modelId) ? data.conversation.modelId : DEFAULT_CHAT_MODEL_ID)
        setMessages(data.conversation.messages.map((item) => ({ id: item.id, role: item.role, parts: [{ type: 'text' as const, text: item.content }] })))
      })
      .catch(() => { if (!cancelled) setHistoryLoading(false) })
      .finally(() => { if (!cancelled) setHistoryLoading(false) })
    return () => { cancelled = true }
  }, [initialConversationId, setMessages])

  useEffect(() => {
    let cancelled = false
    const refreshQuota = async () => {
      try {
        const response = await fetch('/api/usage/quota', { cache: 'no-store' })
        if (!response.ok) return
        const data = await response.json() as { quota?: { dayUsed: number; perDay: number }; personalProviders?: string[] }
        if (!cancelled && data.quota) setQuota({ dayUsed: data.quota.dayUsed, perDay: data.quota.perDay })
        if (!cancelled) setPersonalProviders(data.personalProviders ?? [])
      } catch {
        // Quota status is informative; server-side enforcement remains authoritative.
      }
    }
    void refreshQuota()
    return () => { cancelled = true }
  }, [status])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  function submit(text: string) {
    const value = text.trim()
    if (!value || busy) return
    void (async () => {
      let activeConversationId = conversationId
      if (!activeConversationId) {
        const response = await fetch('/api/history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modelId: model, title: value.slice(0, 72) }) })
        const data = await response.json() as { id?: string; error?: string }
        if (!response.ok || !data.id) { setInput(value); return }
        activeConversationId = data.id
        setConversationId(data.id)
      }
      sendMessage({ text: value }, { body: { model, conversationId: activeConversationId } })
      setInput('')
    })()
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault()
      submit(input)
    }
  }

  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-8">
        <div className="inline-flex items-center gap-2 rounded-lg border border-input bg-card px-3 py-2 text-sm font-medium">
          <Sparkles className="size-4 text-primary" aria-hidden="true" />
          <label htmlFor="chat-model" className="sr-only">
            Choose AI model
          </label>
          <select
            id="chat-model"
            value={model}
            onChange={(event) => setModel(event.target.value)}
            disabled={busy}
            aria-label="Choose AI model"
            className="max-w-[240px] cursor-pointer bg-transparent outline-none disabled:cursor-not-allowed"
          >
            {CHAT_MODELS.map((item) => (
              <option key={item.id} value={item.id} disabled={item.status !== 'available'}>
                {item.name}{item.status !== 'available' ? ' — Pending review' : ''}
              </option>
            ))}
          </select>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => { setMessages([]); setConversationId(null); setInput('') }}
            className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">New chat</span>
          </button>
        )}
      </div>

      <p className="border-b border-border px-4 py-2 text-center text-xs text-muted-foreground md:px-8">
        {usesPersonalKey ? 'Personal API key · provider quota applies' : `Free usage · ${quota ? `${Math.min(quota.dayUsed, quota.perDay)}/${quota.perDay} daily requests used` : 'quota status loading'}`}
      </p>
      <div ref={scrollRef} className="flex-1 overflow-y-auto" aria-live="polite">
        {historyLoading ? <p className="p-8 text-center text-sm text-muted-foreground">Loading conversation…</p> : messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-8 px-4 py-10 text-center">
            <div className="flex flex-col items-center gap-4">
              <LogoMark className="size-12" />
              <h1 className="text-2xl font-semibold text-balance md:text-3xl">What are we building today?</h1>
              <p className="text-muted-foreground">
                Chatting with <span className="font-medium text-foreground">{modelName}</span>.
              </p>
            </div>
            <div className="grid w-full gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => submit(suggestion)}
                  className="rounded-xl border border-border bg-card p-4 text-left text-sm leading-relaxed transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md hover:shadow-primary/5"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 md:px-8">
            {messages.map((message) => (
              <li key={message.id} className={cn('flex gap-3', message.role === 'user' && 'justify-end')}>
                {message.role === 'assistant' && <LogoMark className="mt-0.5 size-7 shrink-0" />}
                <div
                  className={cn(
                    'max-w-[85%] text-[15px] leading-relaxed whitespace-pre-wrap',
                    message.role === 'user'
                      ? 'rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground'
                      : 'pt-0.5',
                  )}
                >
                  <span className="sr-only">{message.role === 'user' ? 'You:' : 'KYLOOT:'}</span>
                  {message.parts.map((part, index) =>
                    part.type === 'text' ? <span key={index}>{part.text}</span> : null,
                  )}
                </div>
              </li>
            ))}
            {status === 'submitted' && (
              <li className="flex gap-3">
                <LogoMark className="size-7 shrink-0" />
                <span className="flex items-center gap-1 pt-2" aria-label="Thinking">
                  {[0, 1, 2].map((index) => (
                    <span
                      key={index}
                      className="size-1.5 animate-bounce rounded-full bg-primary"
                      style={{ animationDelay: `${index * 120}ms` }}
                    />
                  ))}
                </span>
              </li>
            )}
            {error && (
              <li
                role="alert"
                className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm"
              >
                {error.message || 'Something went wrong generating a response.'}
                <button type="button" onClick={() => regenerate({ body: { model } })} className="font-medium text-primary hover:underline">
                  Retry
                </button>
              </li>
            )}
          </ol>
        )}
      </div>

      <div className="border-t border-border bg-background px-4 py-4 md:px-8">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            submit(input)
          }}
          className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-input bg-card p-2 shadow-sm transition-shadow focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15"
        >
          <label htmlFor="chat-input" className="sr-only">
            Message
          </label>
          <textarea
            id="chat-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Message KYLOOT…"
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground md:text-sm"
          />
          {busy ? (
            <button
              type="button"
              onClick={() => stop()}
              className="inline-flex size-10 items-center justify-center rounded-xl bg-inverse text-inverse-foreground"
              aria-label="Stop generating"
            >
              <Square className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-all hover:brightness-110 disabled:opacity-40"
              aria-label="Send message"
            >
              <ArrowUp className="size-4" />
            </button>
          )}
        </form>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Responses are generated by AI and may be inaccurate.
        </p>
      </div>
    </div>
  )
}
