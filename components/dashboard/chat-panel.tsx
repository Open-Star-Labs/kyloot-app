'use client'

import { useChat } from '@ai-sdk/react'
import { ArrowUp, Check, Copy, FileUp, Mic, Plus, RotateCcw, Sparkles, Square, ThumbsDown, ThumbsUp, Trash2, Volume2, VolumeX, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { LogoMark } from '@/components/logo'
import { DEFAULT_MODEL_ID, getModel } from '@/lib/models'
import { cn } from '@/lib/utils'

const SUGGESTIONS = [
  'برای شروع یک پروژه جدید از کجا شروع کنم؟',
  'هوش مصنوعی مولد را ساده توضیح بده.',
  'یک تابع TypeScript برای مدیریت درخواست‌های API بنویس.',
  'برای بهتر شدن ایده‌ام چند پیشنهاد بده.',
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
  const [uploadedFiles, setUploadedFiles] = useState<Array<{ id: string; name: string; size: number; mimeType: string }>>([])
  const [messageFileIds, setMessageFileIds] = useState<Record<string, string[]>>({})
  const [uploading, setUploading] = useState(false)
  const [voiceListening, setVoiceListening] = useState(false)
  const [voiceBusy, setVoiceBusy] = useState(false)
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Record<string, 'up' | 'down'>>({})
  const [savingFeedback, setSavingFeedback] = useState<Record<string, boolean>>({})
  const fileInputRef = useRef<HTMLInputElement>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const voiceChunksRef = useRef<Blob[]>([])
  const pendingFileIdsRef = useRef<string[]>([])
  const { messages, sendMessage, status, stop, error, regenerate, setMessages } = useChat()
  const scrollRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const busy = status === 'submitted' || status === 'streaming'
  const wasBusyRef = useRef(false)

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
    if (!conversationId) {
      setFeedback({})
      return
    }
    let cancelled = false
    fetch(`/api/feedback?conversationId=${encodeURIComponent(conversationId)}`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Saved feedback could not be loaded.')
        return response.json() as Promise<{ feedback: Record<string, 'up' | 'down'> }>
      })
      .then((data) => {
        if (!cancelled) setFeedback(data.feedback ?? {})
      })
      .catch(() => {
        if (!cancelled) setStorageError('Saved feedback could not be loaded. You can still continue chatting.')
      })
    return () => { cancelled = true }
  }, [conversationId])

  useEffect(() => {
    if (busy) {
      wasBusyRef.current = true
      return
    }
    if (!wasBusyRef.current || status !== 'ready' || !conversationId) return
    wasBusyRef.current = false
    let cancelled = false
    fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Saved messages could not be refreshed.')
        return response.json() as Promise<{ messages: Array<{ id: string; role: 'user' | 'assistant'; parts: Array<{ type: 'text'; text: string }>; attachments?: string[] }> }>
      })
      .then((data) => {
        if (!cancelled) setMessages(data.messages)
      })
      .catch(() => {
        if (!cancelled) setStorageError('The response was generated, but the saved message IDs could not be refreshed.')
      })
    return () => { cancelled = true }
  }, [busy, status, conversationId, setMessages])

  async function submitFeedback(messageId: string, rating: 'up' | 'down') {
    if (!conversationId || savingFeedback[messageId]) return
    setSavingFeedback((current) => ({ ...current, [messageId]: true }))
    setStorageError('')
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, conversationId, rating }),
      })
      const result = await response.json() as { error?: string; saved?: boolean }
      if (!response.ok || !result.saved) throw new Error(result.error || 'Feedback could not be saved.')
      setFeedback((current) => ({ ...current, [messageId]: rating }))
    } catch (cause) {
      setStorageError(cause instanceof Error ? cause.message : 'Feedback could not be saved.')
    } finally {
      setSavingFeedback((current) => ({ ...current, [messageId]: false }))
    }
  }

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    if (!pendingFileIdsRef.current.length) return
    const latestUserMessage = [...messages].reverse().find((message) => message.role === 'user')
    if (!latestUserMessage) return
    const ids = pendingFileIdsRef.current
    pendingFileIdsRef.current = []
    setMessageFileIds((current) => ({ ...current, [latestUserMessage.id]: ids }))
  }, [messages])

  useEffect(() => () => {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop())
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }, [])

  async function submit(text: string) {
    const value = text.trim()
    if ((!value && uploadedFiles.length === 0) || busy || loadingConversation) return
    setStorageError('')
    let activeId = conversationId
    if (!activeId) {
      try {
        const response = await fetch('/api/conversations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: (value || 'Image analysis').slice(0, 80), modelId: model }),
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
    const imageFiles = uploadedFiles.filter((file) => file.mimeType.startsWith('image/'))
    const otherFiles = uploadedFiles.filter((file) => !file.mimeType.startsWith('image/'))
    if (imageFiles.length > 4) {
      setStorageError('Please attach no more than four images to one message.')
      return
    }
    const attachmentNote = otherFiles.length
      ? `\n\n[Other files saved in KYLOOT: ${otherFiles.map((file) => file.name).join(', ')}. Only PNG, JPG, and WebP images are currently sent for visual analysis.]`
      : ''
    pendingFileIdsRef.current = imageFiles.map((file) => file.id)
    sendMessage(
      { text: (value || (imageFiles.length ? 'Please analyze the attached image(s).' : '')) + attachmentNote },
      { body: { model, conversationId: activeId, fileIds: imageFiles.map((file) => file.id) } },
    )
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
      const added: Array<{ id: string; name: string; size: number; mimeType: string }> = []
      for (const file of Array.from(files)) {
        const form = new FormData()
        form.append('file', file)
        const response = await fetch('/api/files', { method: 'POST', body: form })
        const result = await response.json() as { file?: { id: string; name: string; size: number; mimeType: string }; error?: string }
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

  async function toggleReadAloud(messageId: string, text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setStorageError('مرورگر شما از تبدیل متن به گفتار پشتیبانی نمی‌کند.')
      return
    }
    if (speakingMessageId === messageId) {
      window.speechSynthesis.cancel()
      setSpeakingMessageId(null)
      return
    }

    const synth = window.speechSynthesis
    synth.cancel()

    // Firefox and some Windows speech services load their voice list asynchronously.
    let voices = synth.getVoices()
    if (!voices.length) {
      await new Promise<void>((resolve) => {
        let settled = false
        const finish = () => {
          if (settled) return
          settled = true
          synth.removeEventListener('voiceschanged', finish)
          window.clearTimeout(timeoutId)
          resolve()
        }
        const timeoutId = window.setTimeout(finish, 1800)
        synth.addEventListener('voiceschanged', finish)
      })
      voices = synth.getVoices()
    }

    const persianVoice = voices.find((voice) => /^fa([_-]|$)/i.test(voice.lang))
    if (!persianVoice) {
      setSpeakingMessageId(null)
      setStorageError('صدای فارسی روی ویندوز یا مرورگر فعال نیست. یک صدای فارسی (Persian / فارسی) به تنظیمات گفتار دستگاه اضافه کن؛ پاسخ با صدای انگلیسی خوانده نمی‌شود.')
      return
    }

    // Keep the displayed brand spelling, but pronounce it naturally in Persian audio.
    const spokenText = text.replace(/\bKYLOOT\b/gi, 'کایلوت')
    const utterance = new SpeechSynthesisUtterance(spokenText)
    utterance.lang = persianVoice.lang
    utterance.voice = persianVoice
    utterance.rate = 0.95
    utterance.onend = () => setSpeakingMessageId(null)
    utterance.onerror = () => {
      setSpeakingMessageId(null)
      setStorageError('پخش صدای فارسی انجام نشد. تنظیمات صدای فارسی دستگاه را بررسی کن.')
    }
    setSpeakingMessageId(messageId)
    synth.speak(utterance)
  }

  async function sendVoiceRecording(blob: Blob) {
    if (!blob.size) {
      setStorageError('No audio was recorded. Please try again.')
      return
    }
    if (blob.size > 2.5 * 1024 * 1024) {
      setStorageError('The voice message is too large. Please record a shorter message.')
      return
    }
    setVoiceBusy(true)
    setStorageError('')
    try {
      let activeId = conversationId
      if (!activeId) {
        const createResponse = await fetch('/api/conversations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Voice conversation', modelId: model }),
        })
        const created = await createResponse.json() as { id?: string; error?: string }
        if (!createResponse.ok || !created.id) throw new Error(created.error || 'Could not create a conversation.')
        activeId = created.id
        setConversationId(activeId)
        router.replace(`/dashboard/chat?conversationId=${encodeURIComponent(activeId)}&model=${encodeURIComponent(model)}`)
      }

      const bytes = new Uint8Array(await blob.arrayBuffer())
      let binary = ''
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)))
      }
      const response = await fetch('/api/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: activeId,
          mimeType: blob.type || 'audio/webm',
          audioBase64: btoa(binary),
        }),
      })
      const result = await response.json() as { transcript?: string; response?: string; userMessageId?: string; assistantMessageId?: string; error?: string }
      if (!response.ok || !result.transcript || !result.response) {
        throw new Error(result.error || 'KYLOOT could not process this voice message.')
      }

      const userMessage = {
        id: result.userMessageId || crypto.randomUUID(),
        role: 'user' as const,
        parts: [{ type: 'text' as const, text: result.transcript }],
      }
      const assistantMessage = {
        id: result.assistantMessageId || crypto.randomUUID(),
        role: 'assistant' as const,
        parts: [{ type: 'text' as const, text: result.response }],
      }
      setMessages((current) => [...current, userMessage, assistantMessage])
      toggleReadAloud(assistantMessage.id, result.response)
    } catch (cause) {
      setStorageError(cause instanceof Error ? cause.message : 'Voice chat failed. Please try again.')
    } finally {
      setVoiceBusy(false)
    }
  }

  async function toggleVoiceInput() {
    if (voiceListening) {
      recorderRef.current?.stop()
      setVoiceListening(false)
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setStorageError('Audio recording is not supported in this browser. Please use a recent browser with microphone access.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      voiceChunksRef.current = []
      const preferredType = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
        .find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, preferredType ? { mimeType: preferredType } : undefined)
      recorderRef.current = recorder
      recorder.ondataavailable = (event) => {
        if (event.data.size) voiceChunksRef.current.push(event.data)
      }
      recorder.onerror = () => {
        setVoiceListening(false)
        setStorageError('Microphone recording failed. Check the browser microphone permission.')
        stream.getTracks().forEach((track) => track.stop())
      }
      recorder.onstop = () => {
        const recording = new Blob(voiceChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        stream.getTracks().forEach((track) => track.stop())
        mediaStreamRef.current = null
        recorderRef.current = null
        void sendVoiceRecording(recording)
      }
      recorder.start(250)
      setVoiceListening(true)
      setStorageError('Recording… press the microphone button again to send your voice message.')
    } catch {
      setStorageError('Microphone permission was denied or the microphone is unavailable.')
      setVoiceListening(false)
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
            {messages.map((m) => {
              const attachments = (m as typeof m & { attachments?: string[] }).attachments ?? messageFileIds[m.id] ?? []
              return (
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
                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((fileId) => (
                        <img
                          key={fileId}
                          src={`/api/files/${encodeURIComponent(fileId)}?inline=1`}
                          alt="Attached image"
                          className="max-h-64 max-w-full rounded-xl border border-border object-contain"
                          loading="lazy"
                        />
                      ))}
                    </div>
                  )}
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
                      <button type="button" onClick={() => void submitFeedback(m.id, 'up')} className={cn('inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent', feedback[m.id] === 'up' && 'bg-primary/10 text-primary')} aria-label="Helpful response" aria-pressed={feedback[m.id] === 'up'} disabled={Boolean(savingFeedback[m.id])}>
                        <ThumbsUp className="size-3.5" />
                      </button>
                      <button type="button" onClick={() => void submitFeedback(m.id, 'down')} className={cn('inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent', feedback[m.id] === 'down' && 'bg-primary/10 text-primary')} aria-label="Not helpful response" aria-pressed={feedback[m.id] === 'down'} disabled={Boolean(savingFeedback[m.id])}>
                        <ThumbsDown className="size-3.5" />
                      </button>
                      {feedback[m.id] && <span className="text-xs text-muted-foreground">Thanks for your feedback</span>}
                    </div>
                  )}
                </div>
              </li>
              )
            })}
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
          <div className="mx-auto mb-2 flex max-w-3xl flex-wrap gap-3">
            {uploadedFiles.map((file) => (
              <div key={file.id} className="relative flex max-w-44 flex-col gap-1 rounded-xl border border-border bg-card p-2 text-xs">
                {file.mimeType.startsWith('image/') ? (
                  <img src={`/api/files/${encodeURIComponent(file.id)}?inline=1`} alt={file.name} className="h-24 w-36 rounded-lg object-cover" />
                ) : (
                  <div className="flex h-24 w-36 items-center justify-center rounded-lg bg-muted"><FileUp className="size-6 text-muted-foreground" /></div>
                )}
                <span className="max-w-36 truncate" title={file.name}>{file.name}</span>
                <button type="button" onClick={() => void removeUploadedFile(file.id)} aria-label={`Remove ${file.name}`} className="absolute right-1 top-1 inline-flex size-7 items-center justify-center rounded-full bg-background/90 text-muted-foreground hover:text-destructive"><X className="size-3.5" /></button>
              </div>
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
          <button type="button" onClick={() => void toggleVoiceInput()} disabled={busy || voiceBusy || loadingConversation} className={cn('inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent disabled:opacity-40', (voiceListening || voiceBusy) && 'bg-primary/10 text-primary')} aria-label={voiceListening ? 'Stop and send voice message' : voiceBusy ? 'Processing voice message' : 'Start voice chat'} title={voiceListening ? 'Stop and send voice message' : voiceBusy ? 'Processing voice message' : 'Voice chat'}>
            {voiceBusy ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : voiceListening ? <Square className="size-3.5 fill-current" /> : <Mic className="size-4" />}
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
        <p className="mt-2 text-center text-xs text-muted-foreground">{voiceListening ? 'Recording… press the microphone again to send.' : voiceBusy ? 'KYLOOT is processing your voice message…' : 'Voice chat records one message at a time; KYLOOT replies with spoken audio.'}</p>
        <p className="mt-1 text-center text-xs text-muted-foreground">Responses are generated by AI and may be inaccurate.</p>
      </div>
    </div>
  )
}
