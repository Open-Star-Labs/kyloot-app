'use client'

import { useChat } from '@ai-sdk/react'
import { ArrowUp, Check, Copy, Plus, RotateCcw, Sparkles, Square, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { LogoMark } from '@/components/logo'
import { DEFAULT_MODEL_ID, getModel } from '@/lib/models'
import { cn } from '@/lib/utils'

const SUGGESTIONS = [
  'Draft a launch email for our new routing feature',
  'Explain retrieval-augmented generation in 3 sentences',
  'Write a TypeScript function to debounce API calls',
  'Compare fast vs. flagship models for support triage',
]

export function ChatPanel({
  initialConversationId,
}: {
  initialModel?: string
  initialConversationId?: string
}) {
  const model = DEFAULT_MODEL_ID
  const [input, setInput] = useState('')
  const [conversationId, setConversationId] = useState<string | undefined>(initialConversationId)
  const [loadingConversation, setLoadingConversation] = useState(Boolean(initialConversationId))
  const [storageError, setStorageError] = useState('')
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null)
  const [deletingConversation, setDeletingConversation] = useState(false)
  const { messages, sendMessage, status, stop, error, regenerate, setMessages } = useChat()
  const scrollRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const busy = status === 'submitted' || status === 'streaming'

  useEffect(() => {
    if (!initialConversationId) return
    let cancelled = false
    setLoadingConversation(true)
    fetch(`/api/conversations/${encodeURIComponent(initialConversationId)}/messages`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('This conversation could not be loaded.')
        return response.json() as Promise<{ messages: Array<{ id: string; role: 'user' | 'assistant'; parts: Array<{ type: 'text'; text: string }> }> }>
      })
      .then((data) => {
        if (!cancelled) {
          setMessages(data.messages)
          setConversationId(initialConversationId)
          setStorageError('')
        }
      })
      .catch((cause) => {
        if (!cancelled) setStorageError(cause instanceof Error ? cause.message : 'This conversation could not be loaded.')
      })
      .finally(() => {
        if (!cancelled) setLoadingConversation(false)
      })
    return () => {
      cancelled = true
    }
  }, [initialConversationId, setMessages])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  async function submit(text: string) {
    const value = text.trim()
    if (!value || busy || loadingConversation) return
    setStorageError('')
    let activeId = conversationId
    if (!activeId) {
      try {
        const response = await fetch('/api/conversations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: value.slice(0, 80), modelId: model }),
        })
        const result = await response.json() as { id?: string; error?: string }
        if (!response.ok || !result.id) throw new Error(result.error || 'Could not create a conversation.')
        activeId = result.id
        setConversationId(activeId)
        router.replace(`/dashboard/chat?conversationId=${encodeURIComponent(activeId)}&model=${encodeURIComponent(model)}`)
      } catch (cause) {
        setStorageError(cause instanceof Error ? cause.message : 'Conversation storage is unavailable.')
        return
      }
    }
    sendMessage({ text: value }, { body: { model, conversationId: activeId } })
    setInput('')
  }

  async function copyAssistantMessage(messageId: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedMessageId(messageId)
      window.setTimeout(() => setCopiedMessageId((current) => current === messageId ? null : current), 1800)
    } catch {
      setStorageError('Clipboard access is unavailable in this browser.')
    }
  }

  async function deleteCurrentConversation() {
    if (!conversationId || deletingConversation || busy) return
    if (!window.confirm('Delete this conversation and its saved messages? This cannot be undone.')) return
    setDeletingConversation(true)
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('This conversation could not be deleted.')
      setMessages([])
      setConversationId(undefined)
      setStorageError('')
      router.replace('/dashboard/chat')
    } catch (cause) {
      setStorageError(cause instanceof Error ? cause.message : 'This conversation could not be deleted.')
    } finally {
      setDeletingConversation(false)
    }
  }

  function startNewChat() {
    stop()
    setMessages([])
    setConversationId(undefined)
    setStorageError('')
    router.replace('/dashboard/chat')
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault()
      void submit(input)
    }
  }

  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-8">
        <div className="inline-flex h-9 items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm font-medium">
          <Sparkles className="size-4 text-primary" aria-hidden="true" />
          <span>Gemini 3.5 Flash Lite</span>
          <span className="text-xs font-normal text-muted-foreground">Google · Preview</span>
        </div>
        <div className="flex items-center gap-1">
          {conversationId && (
            <button
              type="button"
              onClick={() => void deleteCurrentConversation()}
              disabled={deletingConversation || busy}
              className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
              aria-label="Delete conversation"
              title="Delete conversation"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{deletingConversation ? 'Deleting…' : 'Delete'}</span>
            </button>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              onClick={startNewChat}
              className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Plus className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">New chat</span>
            </button>
          )}
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto" aria-live="polite">
        {loadingConversation ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Loading saved conversation…</div>
        ) : messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-8 px-4 py-10 text-center">
            <div className="flex flex-col items-center gap-4">
              <LogoMark className="size-12" />
              <h1 className="text-2xl font-semibold text-balance md:text-3xl">What are we building today?</h1>
              <p className="text-muted-foreground">
                Chatting with <span className="font-medium text-foreground">{getModel(model)?.name}</span>. Gemini is connected for this experimental preview.
              </p>
            </div>
            <div className="grid w-full gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void submit(s)}
                  className="rounded-xl border border-border bg-card p-4 text-left text-sm leading-relaxed transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md hover:shadow-primary/5"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 md:px-8">
            {messages.map((m) => (
              <li key={m.id} className={cn('flex gap-3', m.role === 'user' && 'justify-end')}>
                {m.role === 'assistant' && <LogoMark className="mt-0.5 size-7 shrink-0" />}
                <div className={cn('flex min-w-0 max-w-[85%] flex-col gap-2', m.role === 'user' && 'items-end')}>
                  <div
                    className={cn(
                      'text-[15px] leading-relaxed whitespace-pre-wrap break-words',
                      m.role === 'user' ? 'rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground' : 'pt-0.5',
                    )}
                  >
                    <span className="sr-only">{m.role === 'user' ? 'You:' : 'KYLOOT:'}</span>
                    {m.parts.map((part, i) => (part.type === 'text' ? <span key={i}>{part.text}</span> : null))}
                  </div>
                  {m.role === 'assistant' && m.parts.some((part) => part.type === 'text') && (
                    <button
                      type="button"
                      onClick={() => void copyAssistantMessage(
                        m.id,
                        m.parts.map((part) => part.type === 'text' ? part.text : '').join(''),
                      )}
                      className="inline-flex h-8 items-center gap-1.5 self-start rounded-lg px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      aria-label="Copy response"
                    >
                      {copiedMessageId === m.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                      {copiedMessageId === m.id ? 'Copied' : 'Copy'}
                    </button>
                  )}
                </div>
              </li>
            ))}
            {status === 'submitted' && (
              <li className="flex gap-3">
                <LogoMark className="size-7 shrink-0" />
                <span className="flex items-center gap-1 pt-2" aria-label="Thinking">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-1.5 animate-bounce rounded-full bg-primary" style={{ animationDelay: `${i * 120}ms` }} />
                  ))}
                </span>
              </li>
            )}
            {error && (
              <li role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
                Something went wrong generating a response.
                <button type="button" onClick={() => regenerate()} className="font-medium text-primary hover:underline">
                  Retry
                </button>
              </li>
            )}
          </ol>
        )}
      </div>

      <div className="border-t border-border bg-background px-4 py-4 md:px-8">
        {(storageError || (error && !loadingConversation)) && (
          <p role="alert" className="mx-auto mb-2 max-w-3xl rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {storageError || 'The chat request failed. Please try again.'}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit(input)
          }}
          className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-input bg-card p-2 shadow-sm transition-shadow focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15"
        >
          <label htmlFor="chat-input" className="sr-only">Message</label>
          <textarea
            id="chat-input"
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              e.currentTarget.style.height = 'auto'
              e.currentTarget.style.height = `${Math.min(e.currentTarget.scrollHeight, 160)}px`
            }}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Message KYLOOT…"
            disabled={loadingConversation}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground md:text-sm"
          />
          {busy ? (
            <button type="button" onClick={() => stop()} className="inline-flex size-10 items-center justify-center rounded-xl bg-inverse text-inverse-foreground" aria-label="Stop generating">
              <Square className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim() || loadingConversation}
              className="inline-flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-all hover:brightness-110 disabled:opacity-40"
              aria-label="Send message"
            >
              <ArrowUp className="size-4" />
            </button>
          )}
        </form>
        <p className="mt-2 text-center text-xs text-muted-foreground">Responses are generated by AI and may be inaccurate.</p>
      </div>
    </div>
  )
}
