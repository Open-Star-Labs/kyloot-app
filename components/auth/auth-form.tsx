'use client'

import { ArrowRight, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { completeEmailSignup, signIn, startEmailSignup, verifyEmailSignupCode } from '@/lib/api/auth'
import { cn } from '@/lib/utils'

type Mode = 'login' | 'signup'
type SignupStep = 'email' | 'code' | 'details'
type Errors = Partial<Record<'name' | 'email' | 'password' | 'confirmPassword' | 'code' | 'form', string>>
const EMAIL_RE = /^\\S+@\\S+\\.\\S+$/

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter()
  const id = useId()
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [notice, setNotice] = useState('')
  const [signupStep, setSignupStep] = useState<SignupStep>('email')
  const [email, setEmail] = useState('')
  const [signupState, setSignupState] = useState('')
  const isSignup = mode === 'signup'

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('error') === 'github') {
      const reason = params.get('reason')
      const message = reason === 'state_mismatch'
        ? 'Your sign-in session expired or could not be verified. Please try again.'
        : reason === 'missing_parameters'
          ? 'GitHub returned an incomplete sign-in response. Please try again.'
          : reason === 'session_creation_failed'
            ? 'GitHub authorized KYLOOT, but Appwrite could not finish creating your session. Please try again.'
            : 'GitHub sign-in could not be completed. Please try again or use email and password.'
      setErrors({ form: message })
    }
  }, [])

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setErrors({})
    setNotice('')
    setPending(true)
    try {
      if (!isSignup) {
        const loginEmail = String(form.get('email') ?? '').trim()
        const password = String(form.get('password') ?? '')
        if (!EMAIL_RE.test(loginEmail) || !password) {
          setErrors({ form: 'Enter a valid email address and password.' })
          return
        }
        await signIn({ email: loginEmail, password })
        router.push('/dashboard')
        router.refresh()
        return
      }

      if (signupStep === 'email') {
        const nextEmail = String(form.get('email') ?? '').trim().toLowerCase()
        if (!EMAIL_RE.test(nextEmail)) {
          setErrors({ email: 'Enter a valid email address.' })
          return
        }
        const result = await startEmailSignup(nextEmail)
        setEmail(nextEmail)
        setSignupState(result.state)
        setSignupStep('code')
        setNotice('A 6-digit code has been sent to your email. It is valid for 15 minutes.')
        return
      }

      if (signupStep === 'code') {
        const code = String(form.get('code') ?? '').replace(/\\s/g, '')
        if (!/^\\d{6}$/.test(code)) {
          setErrors({ code: 'Enter the 6-digit code from your email.' })
          return
        }
        await verifyEmailSignupCode(signupState, code)
        setSignupStep('details')
        setNotice('Email verified. Now complete your KYLOOT account details.')
        return
      }

      const name = String(form.get('name') ?? '').trim()
      const password = String(form.get('password') ?? '')
      const confirmPassword = String(form.get('confirmPassword') ?? '')
      const nextErrors: Errors = {}
      if (name.length < 2) nextErrors.name = 'Please enter your name.'
      if (password.length < 8 || password.length > 256) nextErrors.password = 'Use a password between 8 and 256 characters.'
      if (password !== confirmPassword) nextErrors.confirmPassword = 'The passwords do not match.'
      if (Object.keys(nextErrors).length) {
        setErrors(nextErrors)
        return
      }
      await completeEmailSignup({ name, password, confirmPassword })
      router.push('/dashboard')
      router.refresh()
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : 'Something went wrong. Please try again.' })
    } finally {
      setPending(false)
    }
  }

  const fieldClass = (hasError?: string) => cn(
    'h-12 w-full rounded-xl border bg-card px-4 text-base outline-none transition-shadow placeholder:text-muted-foreground/70 focus:ring-4 focus:ring-primary/15 md:text-sm',
    hasError ? 'border-destructive focus:border-destructive' : 'border-input focus:border-primary',
  )
  const showSocial = !isSignup || signupStep === 'email'

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {showSocial && <>
        <button
          type="button"
          onClick={() => window.location.assign('/api/auth/github')}
          className="inline-flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-input bg-card font-medium transition-colors hover:bg-accent"
        >
          <svg className="size-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.56.1.76-.24.76-.54v-2.1c-3.1.67-3.76-1.32-3.76-1.32-.5-1.29-1.23-1.63-1.23-1.63-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15.99 1.7 2.6 1.21 3.23.93.1-.72.39-1.21.7-1.49-2.47-.28-5.07-1.24-5.07-5.5 0-1.22.44-2.21 1.15-2.99-.12-.28-.5-1.42.11-2.95 0 0 .94-.3 3.05 1.14a10.6 10.6 0 0 1 5.55 0c2.11-1.44 3.05-1.14 3.05-1.14.61 1.53.23 2.67.11 2.95.72.78 1.15 1.77 1.15 2.99 0 4.27-2.6 5.21-5.08 5.49.4.35.75 1.02.75 2.06v3.08c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z"/></svg>
          Continue with GitHub
        </button>
        <div className="relative flex items-center gap-3" aria-hidden="true">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">or continue with email</span>
          <div className="h-px flex-1 bg-border" />
        </div>
      </>}

      {!isSignup || signupStep === 'email' ? <div className="flex flex-col gap-2">
        <label htmlFor={id + '-email'} className="text-sm font-medium">Email address</label>
        <input id={id + '-email'} name="email" type="email" autoComplete="email" defaultValue={isSignup ? email : undefined} placeholder="you@example.com" className={fieldClass(errors.email)} aria-invalid={Boolean(errors.email)} />
        {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
      </div> : null}

      {isSignup && signupStep === 'code' && <>
        <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm">
          Enter the 6-digit code sent to <strong>{email}</strong>.
          <button type="button" onClick={() => { setSignupStep('email'); setNotice(''); setErrors({}) }} className="ml-2 text-primary hover:underline">Change email</button>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={id + '-code'} className="text-sm font-medium">Email verification code</label>
          <input id={id + '-code'} name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" className={fieldClass(errors.code)} aria-invalid={Boolean(errors.code)} />
          {errors.code && <p className="text-sm text-destructive">{errors.code}</p>}
        </div>
      </>}

      {isSignup && signupStep === 'details' && <>
        <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm">
          <strong className="text-primary">Email verified</strong>
          <p className="mt-1 text-muted-foreground">{email}</p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={id + '-name'} className="text-sm font-medium">Full name</label>
          <input id={id + '-name'} name="name" autoComplete="name" placeholder="Your name" className={fieldClass(errors.name)} aria-invalid={Boolean(errors.name)} />
          {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={id + '-password'} className="text-sm font-medium">Password</label>
          <input id={id + '-password'} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={256} placeholder="At least 8 characters" className={fieldClass(errors.password)} aria-invalid={Boolean(errors.password)} />
          {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={id + '-confirm-password'} className="text-sm font-medium">Confirm password</label>
          <input id={id + '-confirm-password'} name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={256} placeholder="Enter your password again" className={fieldClass(errors.confirmPassword)} aria-invalid={Boolean(errors.confirmPassword)} />
          {errors.confirmPassword && <p className="text-sm text-destructive">{errors.confirmPassword}</p>}
        </div>
      </>}

      {!isSignup && <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label htmlFor={id + '-password'} className="text-sm font-medium">Password</label>
          <Link href="/forgot-password" className="text-sm text-primary hover:underline">Forgot password?</Link>
        </div>
        <input id={id + '-password'} name="password" type="password" autoComplete="current-password" placeholder="Enter your password" className={fieldClass(errors.password)} aria-invalid={Boolean(errors.password)} />
      </div>}

      {errors.form && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm leading-relaxed">{errors.form}</div>}
      {notice && <div role="status" className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm leading-relaxed">{notice}</div>}

      <button type="submit" disabled={pending} className="group mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:brightness-110 disabled:opacity-70">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {isSignup ? signupStep === 'email' ? 'Send verification code' : signupStep === 'code' ? 'Verify code' : 'Create account' : 'Sign in'}
        {!pending && <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
      </button>

      {isSignup && signupStep !== 'email' && <button type="button" onClick={() => { setSignupStep(signupStep === 'details' ? 'code' : 'email'); setErrors({}); setNotice('') }} className="text-sm text-muted-foreground hover:text-foreground">
        {signupStep === 'details' ? 'Back to verification code' : 'Back to email'}
      </button>}

      <p className="text-center text-sm text-muted-foreground">
        {isSignup ? 'Already have an account?' : 'New to KYLOOT?'}{' '}
        <Link href={isSignup ? '/login' : '/signup'} className="font-medium text-primary hover:underline">
          {isSignup ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </form>
  )
}
