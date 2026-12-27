'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { requestPasswordRecovery, resendVerification, resetPassword, verifyEmail } from '@/lib/api/auth'

type Mode = 'forgot' | 'verify' | 'reset'
export function AuthActions({ mode }: { mode: Mode }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (mode !== 'verify') return
    const params = new URLSearchParams(window.location.search)
    const userId = params.get('userId') ?? ''
    const secret = params.get('secret') ?? ''
    if (!userId || !secret) {
      setError('This verification link is incomplete. Please request a new email from your account.')
      return
    }
    setPending(true)
    verifyEmail(userId, secret)
      .then(result => setStatus(result.message))
      .catch(reason => setError(reason instanceof Error ? reason.message : 'Email verification failed.'))
      .finally(() => setPending(false))
  }, [mode])

  async function resend() {
    setPending(true)
    setError('')
    try {
      setStatus((await resendVerification()).message)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The request could not be completed.')
    } finally {
      setPending(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    setStatus('')
    try {
      if (mode === 'forgot') {
        const result = await requestPasswordRecovery(email.trim())
        setStatus(result.message)
      } else if (mode === 'reset') {
        const params = new URLSearchParams(window.location.search)
        const userId = params.get('userId') ?? ''
        const secret = params.get('secret') ?? ''
        if (!userId || !secret) throw new Error('This password reset link is incomplete. Request a new one.')
        const result = await resetPassword(userId, secret, password)
        setStatus(result.message)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The request could not be completed.')
    } finally {
      setPending(false)
    }
  }

  if (mode === 'verify') return <div className="flex flex-col gap-4">
    {pending && <p className="text-sm text-muted-foreground">Verifying your email…</p>}
    {status && <p role="status" className="rounded-xl border border-border p-4 text-sm">{status}</p>}
    {error && <p role="alert" className="rounded-xl border border-destructive/30 p-4 text-sm">{error}</p>}
    {error && <button type="button" onClick={resend} disabled={pending} className="h-12 rounded-xl border border-input bg-card font-medium disabled:opacity-60">Send a new verification email</button>}
    <Link href="/dashboard" className="text-sm text-primary hover:underline">Continue to KYLOOT</Link>
  </div>

  return <form onSubmit={submit} className="flex flex-col gap-4">
    {mode === 'forgot' ? <>
      <label htmlFor="recovery-email" className="text-sm font-medium">Email address</label>
      <input id="recovery-email" type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" className="h-12 rounded-xl border border-input bg-card px-4 outline-none focus:border-primary" />
      <button disabled={pending} className="h-12 rounded-xl bg-primary font-medium text-primary-foreground disabled:opacity-60">{pending ? 'Sending…' : 'Send recovery link'}</button>
    </> : <>
      <label htmlFor="new-password" className="text-sm font-medium">New password</label>
      <input id="new-password" type="password" required minLength={8} maxLength={256} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" className="h-12 rounded-xl border border-input bg-card px-4 outline-none focus:border-primary" />
      <button disabled={pending} className="h-12 rounded-xl bg-primary font-medium text-primary-foreground disabled:opacity-60">{pending ? 'Updating…' : 'Update password'}</button>
    </>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {status && <p role="status" className="rounded-xl border border-border p-4 text-sm">{status}</p>}
    <Link href="/login" className="text-center text-sm text-primary hover:underline">Back to sign in</Link>
  </form>
}
