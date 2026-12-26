'use client'

import { useChat } from '@ai-sdk/react'
import { ArrowUp, Check, Copy, FileUp, Mic, Plus, RotateCcw, Sparkles, Square, ThumbsDown, ThumbsUp, Trash2, Volume2, VolumeX, X } from 'lucide-react'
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
  const [uploadedFiles, setUploadedFiles] = useState<Array<{ id: string; name: string; size: number }>>([])
  const [uploading, setUploading] = useState(false)
  const [voiceListening, setVoiceListening] = useState(false)
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Record<string, 'up' | 'down'>>({})
  const fileInputRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<{ start: () => void; stop: () => void; onresult: ((event: unknown) => void) | null; onend: (() => void) | null; onerror: (() => void) | null } | null>(null)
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
    const attachmentNote = uploadedFiles.length
      ? `\\n\\n[Files saved to your KYLOOT workspace: ${uploadedFiles.map((file) => file.name).join(', ')}. File-content analysis is not enabled yet.]`
      : ''
    sendMessage({ text: value + attachmentNote }, { body: { model, conversationId: activeId } })
    setInput('')
    setUploadedFiles([])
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

  async function uploadSelectedFiles(files: FileList | null) {
    if (!files?.length || uploading) return
    setUploading(true)
    setStorageError('')
    try {
      const added: Array<{ id: string; name: string; size: number }> = []
      for (const file of Array.from(files)) {
        const form = new FormData()
        form.append('file', file)
        const response = await fetch('/api/files', { method: 'POST', body: form })
        const result = await response.json() as { file?: { id: string; name: string; size: number }; error?: string }
        if (!response.ok || !result.file) throw new Error(result.error || 'File upload failed.')
        added.push(result.file)
      }
      setUploadedFiles((current) => [...current, ...added])
    } catch (cause) {
      setStorageError(cause instanceof Error ? cause.message : 'File upload failed.')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function removeUploadedFile(fileId: string) {
    try {
      const response = await fetch(`/api/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('The file could not be deleted.')
      setUploadedFiles((current) => current.filter((file) => file.id !== fileId))
    } catch (cause) {
      setStorageError(cause instanceof Error ? cause.message : 'The file could not be deleted.')
    }
  }

  function toggleReadAloud(messageId: string, text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setStorageError('Text-to-speech is not supported in this browser.')
      return
    }
    if (speakingMessageId === messageId) {
      window.speechSynthesis.cancel()
      setSpeakingMessageId(null)
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'fa-IR'
    utterance.onend = () => setSpeakingMessageId(null)
    utterance.onerror = () => setSpeakingMessageId(null)
    setSpeakingMessageId(messageId)
    window.speechSynthesis.speak(utterance)
  }

  function toggleVoiceInput() {
    if (voiceListening) {
      recognitionRef.current?.stop()
      setVoiceListening(false)
      return
    }
    const SpeechRecognitionCtor = (window as unknown as { SpeechRecognition?: new () => typeof recognitionRef.current; webkitSpeechRecognition?: new () => typeof recognitionRef.current }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: new () => typeof recognitionRef.current }).webkitSpeechRecognition
    if (!SpeechRecognitionCtor) {
      setStorageError('Voice input is not supported in this browser. Try a browser with speech recognition support.')
      return
    }
    const recognition = new SpeechRecognitionCtor()
    if (!recognition) return
    recognitionRef.current = recognition
    recognition.onresult = (event: unknown) => {
      const result = event as { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }
      const transcript = result.results?.[0]?.[0]?.transcript
      if (transcript) setInput((current) => current ? current + ' ' + transcript : transcript)
    }
    recognition.onend = () => setVoiceListening(false)
    recognition.onerror = () => {
      setVoiceListening(false)
      setStorageError('Voice recognition stopped. You can type your message instead.')
    }
    ;(recognition as unknown as { lang: string; continuous: boolean; interimResults: boolean }).lang = 'fa-IR'
    ;(recognition as unknown as { continuous: boolean }).continuous = false
    ;(recognition as unknown as { interimResults: boolean }).interimResults = false
    setVoiceListening(true)
    recognition.start()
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
                  {m.role === 'user' && m.parts.some((part) => part.type === 'text') && (
                    <button type="button" onClick={() => void copyAssistantMessage(m.id, m.parts.map((part) => part.type === 'text' ? part.text : '').join(''))} className="inline-flex h-8 items-center gap-1.5 self-end rounded-lg px-2 text-xs text-muted-foreground hover:bg-accent" aria-label="Copy your message">
                      {copiedMessageId === m.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                      {copiedMessageId === m.id ? 'Copied' : 'Copy'}
                    </button>
                  )}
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
                  {m.role === 'assistant' && m.parts.some((part) => part.type === 'text') && (
                    <div className="flex flex-wrap items-center gap-1 self-start">
                      <button type="button" onClick={() => toggleReadAloud(m.id, m.parts.map((part) => part.type === 'text' ? part.text : '').join(''))} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-accent" aria-label="Read response aloud">
                        {speakingMessageId === m.id ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                        {speakingMessageId === m.id ? 'Stop' : 'Read aloud'}
                      </button>
                      <button type="button" onClick={() => setFeedback((current) => ({ ...current, [m.id]: 'up' }))} className={cn('inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent', feedback[m.id] === 'up' && 'bg-primary/10 text-primary')} aria-label="Helpful response" aria-pressed={feedback[m.id] === 'up'}>
                        <ThumbsUp className="size-3.5" />
                      </button>
                      <button type="button" onClick={() => setFeedback((current) => ({ ...current, [m.id]: 'down' }))} className={cn('inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent', feedback[m.id] === 'down' && 'bg-primary/10 text-primary')} aria-label="Not helpful response" aria-pressed={feedback[m.id] === 'down'}>
                        <ThumbsDown className="size-3.5" />
                      </button>
                      {feedback[m.id] && <span className="text-xs text-muted-foreground">Thanks for your feedback</span>}
                    </div>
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
        {uploadedFiles.length > 0 && (
          <div className="mx-auto mb-2 flex max-w-3xl flex-wrap gap-2">
            {uploadedFiles.map((file) => (
              <span key={file.id} className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs">
                <span className="max-w-48 truncate">{file.name}</span>
                <button type="button" onClick={() => void removeUploadedFile(file.id)} aria-label={`Remove ${file.name}`} className="text-muted-foreground hover:text-destructive"><X className="size-3.5" /></button>
              </span>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit(input)
          }}
          className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-input bg-card p-2 shadow-sm transition-shadow focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15"
        >
          <label htmlFor="chat-input" className="sr-only">Message</label>
          <input ref={fileInputRef} type="file" multiple accept=".pdf,.txt,.md,.csv,.docx,.xlsx,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => void uploadSelectedFiles(e.target.files)} />
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading || busy} className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent disabled:opacity-40" aria-label="Upload files" title="Upload files">
            {uploading ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <FileUp className="size-4" />}
          </button>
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
          <button type="button" onClick={toggleVoiceInput} disabled={busy || loadingConversation} className={cn('inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent disabled:opacity-40', voiceListening && 'bg-primary/10 text-primary')} aria-label={voiceListening ? 'Stop voice input' : 'Start voice input'} title={voiceListening ? 'Stop voice input' : 'Voice input'}>
            <Mic className="size-4" />
          </button>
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
