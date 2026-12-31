'use client'

import { useChat } from '@ai-sdk/react'
import { ArrowUp, Check, Copy, Mic, Pencil, Radio, RotateCcw, Sparkles, Square, ThumbsDown, ThumbsUp, Volume2, VolumeX, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { LogoMark } from '@/components/logo'
import { cn } from '@/lib/utils'
import { CHAT_MODELS, DEFAULT_CHAT_MODEL_ID, getReadyChatModel } from '@/lib/ai/provider-registry'

const SUGGESTIONS = [
  'Help me plan a new software feature',
  'Explain retrieval-augmented generation in 3 sentences',
  'Write a TypeScript function to debounce API calls',
  'Compare two approaches for building an AI assistant',
]

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } }
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> }
type RecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: RecognitionEvent) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
  stop: () => void
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => RecognitionLike
  webkitSpeechRecognition?: new () => RecognitionLike
}

function messageText(message: { parts: Array<{ type: string; text?: string }> }) {
  return message.parts.filter((part) => part.type === 'text').map((part) => part.text ?? '').join('')
}

export function ChatPanel({ initialModel, initialConversationId }: { initialModel?: string; initialConversationId?: string }) {
  const [model, setModel] = useState(getReadyChatModel(initialModel) ? initialModel! : DEFAULT_CHAT_MODEL_ID)
  const [input, setInput] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(initialConversationId ?? null)
  const [historyLoading, setHistoryLoading] = useState(Boolean(initialConversationId))
  const [quota, setQuota] = useState<{ dayUsed: number; perDay: number } | null>(null)
  const [personalProviders, setPersonalProviders] = useState<string[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Record<string, 'up' | 'down'>>({})
  const [feedbackBusy, setFeedbackBusy] = useState<string | null>(null)
  const [listening, setListening] = useState(false)
  const [voiceMode, setVoiceMode] = useState(false)
  const [voiceNotice, setVoiceNotice] = useState('')
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const { messages, sendMessage, status, stop, error, regenerate, setMessages } = useChat()
  const scrollRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<RecognitionLike | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const submitRef = useRef<(text: string) => void>(() => undefined)
  const wasBusyRef = useRef(false)
  const voiceModeRef = useRef(false)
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
        fetch(`/api/feedback?conversationId=${encodeURIComponent(initialConversationId)}`, { cache: 'no-store' }).then(async (feedbackResponse) => {
          if (!feedbackResponse.ok || cancelled) return
          const feedbackData = await feedbackResponse.json() as { feedback?: Record<string, 'up' | 'down'> }
          if (!cancelled) setFeedback(feedbackData.feedback ?? {})
        }).catch(() => undefined)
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
      } catch { /* Server-side quota enforcement remains authoritative. */ }
    }
    void refreshQuota()
    return () => { cancelled = true }
  }, [status])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  const startListening = useCallback(async () => {
    if (typeof window === 'undefined') return
    const speechWindow = window as SpeechWindow
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
    if (Recognition) {
      try {
        recognitionRef.current?.stop()
        const recognition = new Recognition()
        recognition.lang = navigator.language || 'en-US'
        recognition.continuous = false
        recognition.interimResults = true
        recognition.onresult = (event) => {
          let transcript = ''
          for (let index = event.resultIndex; index < event.results.length; index += 1) {
            if (event.results[index].isFinal) transcript += event.results[index][0].transcript
          }
          if (transcript.trim()) {
            setInput(transcript.trim())
            if (voiceModeRef.current) submitRef.current(transcript.trim())
          }
        }
        recognition.onend = () => setListening(false)
        recognition.onerror = () => {
          setListening(false)
          setVoiceNotice('Microphone recognition stopped. Check microphone permission and try again.')
        }
        recognitionRef.current = recognition
        recognition.start()
        setListening(true)
        setVoiceNotice('')
        return
      } catch {
        setListening(false)
      }
    }

    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        setVoiceNotice('Microphone recording is not supported here. You can still type or use read-aloud.')
        return
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      audioChunksRef.current = []
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      recorderRef.current = recorder
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data)
      }
      recorder.onstop = async () => {
        setListening(false)
        stream.getTracks().forEach((track) => track.stop())
        mediaStreamRef.current = null
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        audioChunksRef.current = []
        if (!blob.size) return
        const form = new FormData()
        form.append('audio', blob, recorder.mimeType.includes('mp4') ? 'kyloot-voice.mp4' : 'kyloot-voice.webm')
        try {
          const response = await fetch('/api/speech/transcribe', { method: 'POST', body: form })
          const data = await response.json() as { text?: string; error?: string }
          if (!response.ok || !data.text) throw new Error(data.error || 'Speech recognition failed.')
          setInput(data.text)
          setVoiceNotice('')
          if (voiceModeRef.current) submitRef.current(data.text)
        } catch (error) {
          setVoiceNotice(error instanceof Error ? error.message : 'Speech recognition is unavailable.')
        }
      }
      recorder.start()
      setListening(true)
      setVoiceNotice('Listening… press the microphone button again when you finish speaking.')
    } catch {
      setListening(false)
      setVoiceNotice('Microphone permission was denied or the microphone is unavailable.')
    }
  }, [])

  useEffect(() => () => {
    recognitionRef.current?.stop()
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop())
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
  }, [])

  useEffect(() => {
    if (wasBusyRef.current && !busy && voiceMode) {
      const latest = [...messages].reverse().find((item) => item.role === 'assistant')
      const text = latest ? messageText(latest) : ''
      if (text && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = /[\\u0600-\\u06FF]/.test(text) ? 'fa-IR' : (navigator.language || 'en-US')
        utterance.onstart = () => setSpeakingId(latest?.id ?? null)
        utterance.onend = () => {
          setSpeakingId(null)
          if (voiceMode) startListening()
        }
        utterance.onerror = () => {
          setSpeakingId(null)
          setVoiceNotice('Voice playback could not start in this browser.')
        }
        window.speechSynthesis.speak(utterance)
      } else if (voiceMode) {
        startListening()
      }
    }
    wasBusyRef.current = busy
  }, [busy, messages, voiceMode, startListening])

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

  submitRef.current = submit

  async function saveEdit(index: number, messageId: string) {
    const value = editDraft.trim()
    if (!value || !conversationId || busy) return
    const response = await fetch(`/api/history/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: value }),
    })
    if (!response.ok) {
      setVoiceNotice('Could not edit this message. Please try again.')
      return
    }
    setMessages(messages.slice(0, index))
    setEditingId(null)
    setEditDraft('')
    window.setTimeout(() => submit(value), 0)
  }

  async function copyMessage(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      window.setTimeout(() => setCopiedId((current) => current === id ? null : current), 1600)
    } catch {
      setVoiceNotice('Clipboard access is unavailable. Select and copy the message manually.')
    }
  }

  async function rateMessage(messageId: string, rating: 'up' | 'down') {
    if (!conversationId || feedbackBusy) return
    setFeedbackBusy(messageId)
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId, messageId, rating }),
      })
      if (!response.ok) throw new Error('feedback')
      setFeedback((current) => ({ ...current, [messageId]: rating }))
    } catch {
      setVoiceNotice('Feedback could not be saved. Please try again.')
    } finally {
      setFeedbackBusy(null)
    }
  }

  function speakMessage(id: string, text: string) {
    if (!('speechSynthesis' in window)) {
      setVoiceNotice('Text-to-speech is not supported in this browser.')
      return
    }
    if (speakingId === id) {
      window.speechSynthesis.cancel()
      setSpeakingId(null)
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = /[\\u0600-\\u06FF]/.test(text) ? 'fa-IR' : (navigator.language || 'en-US')
    utterance.onstart = () => setSpeakingId(id)
    utterance.onend = () => setSpeakingId(null)
    utterance.onerror = () => setSpeakingId(null)
    window.speechSynthesis.speak(utterance)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault()
      submit(input)
    }
  }

  function toggleVoiceMode() {
    if (voiceMode) {
      voiceModeRef.current = false
      setVoiceMode(false)
      recognitionRef.current?.stop()
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
      setListening(false)
      setSpeakingId(null)
    } else {
      voiceModeRef.current = true
      setVoiceMode(true)
      startListening()
    }
  }

  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-8">
        <div className="inline-flex items-center gap-2 rounded-lg border border-input bg-card px-3 py-2 text-sm font-medium">
          <Sparkles className="size-4 text-primary" aria-hidden="true" />
          <label htmlFor="chat-model" className="sr-only">Choose AI model</label>
          <select id="chat-model" value={model} onChange={(event) => setModel(event.target.value)} disabled={busy} aria-label="Choose AI model" className="max-w-[240px] cursor-pointer bg-transparent outline-none disabled:cursor-not-allowed">
            {CHAT_MODELS.map((item) => <option key={item.id} value={item.id} disabled={item.status !== 'available'}>{item.name}{item.status !== 'available' ? ' — Pending review' : ''}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={toggleVoiceMode} aria-pressed={voiceMode} className={cn('inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors', voiceMode ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-accent')}>
            <Radio className="size-4" /> {voiceMode ? 'Live voice on' : 'Live voice'}
          </button>
          {messages.length > 0 && <button type="button" onClick={() => { setMessages([]); setConversationId(null); setInput(''); setEditingId(null) }} className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"><RotateCcw className="size-4" /><span className="hidden sm:inline">New chat</span></button>}
        </div>
      </div>

      <p className="border-b border-border px-4 py-2 text-center text-xs text-muted-foreground md:px-8">
        {usesPersonalKey ? 'Personal API key · provider quota applies' : `Free usage · ${quota ? `${Math.min(quota.dayUsed, quota.perDay)}/${quota.perDay} daily requests used` : 'quota status loading'}`}
        {voiceMode ? ' · Live voice mode uses your browser microphone and speech playback' : ''}
      </p>
      {voiceNotice && <div role="status" className="flex items-center justify-between gap-3 border-b border-border bg-accent/40 px-4 py-2 text-xs text-muted-foreground"><span>{voiceNotice}</span><button type="button" onClick={() => setVoiceNotice('')} aria-label="Dismiss notice"><X className="size-3.5" /></button></div>}
      <div ref={scrollRef} className="flex-1 overflow-y-auto" aria-live="polite">
        {historyLoading ? <p className="p-8 text-center text-sm text-muted-foreground">Loading conversation…</p> : messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-8 px-4 py-10 text-center">
            <div className="flex flex-col items-center gap-4"><LogoMark className="size-12" /><h1 className="text-2xl font-semibold text-balance md:text-3xl">What are we building today?</h1><p className="text-muted-foreground">Chatting with <span className="font-medium text-foreground">{modelName}</span>.</p></div>
            <div className="grid w-full gap-2 sm:grid-cols-2">{SUGGESTIONS.map((suggestion) => <button key={suggestion} type="button" onClick={() => submit(suggestion)} className="rounded-xl border border-border bg-card p-4 text-left text-sm leading-relaxed transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md hover:shadow-primary/5">{suggestion}</button>)}</div>
          </div>
        ) : (
          <ol className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 md:px-8">
            {messages.map((message, index) => {
              const text = messageText(message)
              const isEditing = editingId === message.id
              return <li key={message.id} className={cn('flex gap-3', message.role === 'user' && 'justify-end')}>
                {message.role === 'assistant' && <LogoMark className="mt-0.5 size-7 shrink-0" />}
                <div className="flex max-w-[88%] min-w-0 flex-col gap-2">
                  {isEditing ? <div className="flex min-w-[260px] flex-col gap-2 rounded-2xl border border-primary/40 bg-card p-3"><textarea value={editDraft} onChange={(event) => setEditDraft(event.target.value)} rows={3} className="w-full resize-y bg-transparent text-sm outline-none" aria-label="Edit your message" /><div className="flex justify-end gap-2"><button type="button" onClick={() => { setEditingId(null); setEditDraft('') }} className="rounded-lg px-3 py-1.5 text-xs hover:bg-accent">Cancel</button><button type="button" onClick={() => void saveEdit(index, message.id)} disabled={!editDraft.trim() || busy} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50">Save & resend</button></div></div> : <div className={cn('text-[15px] leading-relaxed whitespace-pre-wrap break-words', message.role === 'user' ? 'rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground' : 'pt-0.5')}><span className="sr-only">{message.role === 'user' ? 'You:' : 'KYLOOT:'}</span>{text}</div>}
                  {!isEditing && <div className={cn('flex flex-wrap items-center gap-1', message.role === 'user' ? 'justify-end' : 'justify-start')}>
                    <button type="button" onClick={() => void copyMessage(message.id, text)} aria-label="Copy message" title="Copy message" className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground">{copiedId === message.id ? <Check className="size-4 text-primary" /> : <Copy className="size-4" />}</button>
                    {message.role === 'user' && <button type="button" onClick={() => { setEditingId(message.id); setEditDraft(text) }} aria-label="Edit message" title="Edit and resend" className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"><Pencil className="size-4" /></button>}
                    {message.role === 'assistant' && <>
                      <button type="button" onClick={() => speakMessage(message.id, text)} aria-label="Read message aloud" title="Read aloud" className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground">{speakingId === message.id ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}</button>
                      <button type="button" onClick={() => void rateMessage(message.id, 'up')} disabled={busy || feedbackBusy === message.id} aria-label="Helpful response" title="Helpful" className={cn('inline-flex size-8 items-center justify-center rounded-lg hover:bg-accent', feedback[message.id] === 'up' ? 'text-primary' : 'text-muted-foreground')}><ThumbsUp className="size-4" /></button>
                      <button type="button" onClick={() => void rateMessage(message.id, 'down')} disabled={busy || feedbackBusy === message.id} aria-label="Not helpful" title="Not helpful" className={cn('inline-flex size-8 items-center justify-center rounded-lg hover:bg-accent', feedback[message.id] === 'down' ? 'text-primary' : 'text-muted-foreground')}><ThumbsDown className="size-4" /></button>
                    </>}
                  </div>}
                </div>
              </li>
            })}
            {status === 'submitted' && <li className="flex gap-3"><LogoMark className="size-7 shrink-0" /><span className="flex items-center gap-1 pt-2" aria-label="Thinking">{[0, 1, 2].map((index) => <span key={index} className="size-1.5 animate-bounce rounded-full bg-primary" style={{ animationDelay: `${index * 120}ms` }} />)}</span></li>}
            {error && <li role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">{error.message || 'Something went wrong generating a response.'}<button type="button" onClick={() => regenerate({ body: { model, conversationId } })} className="font-medium text-primary hover:underline">Retry</button></li>}
          </ol>
        )}
      </div>

      <div className="border-t border-border bg-background px-4 py-4 md:px-8">
        <form onSubmit={(event) => { event.preventDefault(); submit(input) }} className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-input bg-card p-2 shadow-sm transition-shadow focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15">
          <label htmlFor="chat-input" className="sr-only">Message</label>
          <textarea id="chat-input" value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={onKeyDown} rows={1} placeholder="Message KYLOOT…" className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground md:text-sm" />
          <button type="button" onClick={() => listening ? (recognitionRef.current?.stop(), recorderRef.current?.state === 'recording' && recorderRef.current.stop()) : void startListening()} disabled={busy} aria-label={listening ? 'Stop dictation' : 'Speak to text'} title={listening ? 'Stop microphone' : 'Speech to text'} className={cn('inline-flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors disabled:opacity-40', listening ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent')}><Mic className="size-4" /></button>
          {busy ? <button type="button" onClick={() => stop()} className="inline-flex size-10 items-center justify-center rounded-xl bg-inverse text-inverse-foreground" aria-label="Stop generating"><Square className="size-3.5 fill-current" /></button> : <button type="submit" disabled={!input.trim()} className="inline-flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-all hover:brightness-110 disabled:opacity-40" aria-label="Send message"><ArrowUp className="size-4" /></button>}
        </form>
        <p className="mt-2 text-center text-xs text-muted-foreground">Responses are generated by AI and may be inaccurate. Voice recognition availability depends on your browser.</p>
      </div>
    </div>
  )
}
