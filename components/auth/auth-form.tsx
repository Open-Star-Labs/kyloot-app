'use client'

import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { signIn, signUp } from '@/lib/api/auth'
import { cn } from '@/lib/utils'

type Mode = 'login' | 'signup'
type Errors = Partial<Record<'name' | 'email' | 'password' | 'form', string>>
const EMAIL_RE = /^\\S+@\\S+\\.\\S+$/

function validate(mode: Mode, data: { name: string; email: string; password: string }): Errors {
  const errors: Errors = {}
  if (mode === 'signup' && data.name.trim().length < 2) errors.name = 'Please enter your name.'
  if (!EMAIL_RE.test(data.email)) errors.email = 'Enter a valid email address.'
  if (mode === 'signup' && (data.password.length < 8 || data.password.length > 256)) errors.password = 'Use a password between 8 and 256 characters.'
  if (mode === 'login' && !data.password) errors.password = 'Enter your password.'
  return errors
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter()
  const id = useId()
  const [showPassword, setShowPassword] = useState(false)
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [notice, setNotice] = useState('')
  const isSignup = mode === 'signup'

  useEffect(() => {
    const provider = new URLSearchParams(window.location.search).get('error')
    if (provider === 'github') {
      setErrors({ form: 'GitHub sign-in could not be completed. Please try again or use email and password.' })
    } else if (provider === 'google') {
      setErrors({ form: 'Google sign-in could not be completed. Please try again or use email and password.' })
    }
  }, [])

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const data = {
      name: String(form.get('name') ?? ''),
      email: String(form.get('email') ?? '').trim(),
      password: String(form.get('password') ?? ''),
    }
    const nextErrors = validate(mode, data)
    setErrors(nextErrors)
    setNotice('')
    if (Object.keys(nextErrors).length) return

    setPending(true)
    try {
      if (isSignup) {
        const result = await signUp(data)
        setNotice(result.verificationSent
          ? 'Your account is ready. Check your email for the verification link.'
          : 'Your account is ready. Email verification could not be sent yet; you can request it again after signing in.')
        router.push('/dashboard')
        router.refresh()
      } else {
        await signIn({ email: data.email, password: data.password })
        router.push('/dashboard')
        router.refresh()
      }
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

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <button
        type="button"
        onClick={() => window.location.assign('/api/auth/google')}
        className="inline-flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-input bg-card font-medium transition-colors hover:bg-accent"
      >
        <svg className="size-5" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 3.06 13.22l7.98 6.19C12.73 13.72 17.88 9.5 24 9.5Z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.25 5.48-4.72 7.18l7.62 5.91c4.45-4.1 7.14-10.14 7.14-17.56Z" />
          <path fill="#FBBC05" d="M10.04 28.59A14.4 14.4 0 0 1 9.25 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.52 2.58 10.78l7.46-6.19Z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.89l-7.62-5.91c-2.11 1.45-4.81 2.3-8.28 2.3-6.12 0-11.27-4.22-13.12-9.91l-7.98 6.19C6.51 43.62 14.62 48 24 48Z" />
        </svg>
        Continue with Google
      </button>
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
      {isSignup && <div className="flex flex-col gap-2">
        <label htmlFor={id + '-name'} className="text-sm font-medium">Full name</label>
        <input id={id + '-name'} name="name" autoComplete="name" placeholder="Your name" className={fieldClass(errors.name)} aria-invalid={Boolean(errors.name)} />
        {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
      </div>}

      <div className="flex flex-col gap-2">
        <label htmlFor={id + '-email'} className="text-sm font-medium">Email address</label>
        <input id={id + '-email'} name="email" type="email" autoComplete="email" placeholder="you@example.com" className={fieldClass(errors.email)} aria-invalid={Boolean(errors.email)} />
        {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label htmlFor={id + '-password'} className="text-sm font-medium">Password</label>
          {!isSignup && <Link href="/forgot-password" className="text-sm text-primary hover:underline">Forgot password?</Link>}
        </div>
        <div className="relative">
          <input id={id + '-password'} name="password" type={showPassword ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} placeholder={isSignup ? 'At least 8 characters' : 'Enter your password'} className={cn(fieldClass(errors.password), 'pr-12')} aria-invalid={Boolean(errors.password)} />
          <button type="button" onClick={() => setShowPassword(v => !v)} className="absolute top-1/2 right-2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={showPassword ? 'Hide password' : 'Show password'}>
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
      </div>

      {errors.form && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm leading-relaxed">{errors.form}</div>}
      {notice && <div role="status" className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm leading-relaxed">{notice}</div>}

      <button type="submit" disabled={pending} className="group mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:brightness-110 disabled:opacity-70">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {isSignup ? 'Create account' : 'Sign in'}
        {!pending && <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
      </button>

      <p className="text-center text-sm text-muted-foreground">
        {isSignup ? 'Already have an account?' : 'New to KYLOOT?'}{' '}
        <Link href={isSignup ? '/login' : '/signup'} className="font-medium text-primary hover:underline">
          {isSignup ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </form>
  )
}
