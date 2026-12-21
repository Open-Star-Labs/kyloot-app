'use client'

import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useState, type FormEvent } from 'react'
import { signIn, signUp } from '@/lib/api/auth'
import { ApiError } from '@/lib/api/client'
import { cn } from '@/lib/utils'

type Mode = 'login' | 'signup'
type Errors = Partial<Record<'name' | 'email' | 'password' | 'form', string>>

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate(mode: Mode, data: { name: string; email: string; password: string }): Errors {
  const errors: Errors = {}
  if (mode === 'signup' && data.name.trim().length < 2) errors.name = 'Please enter your full name.'
  if (!EMAIL_RE.test(data.email)) errors.email = 'Enter a valid email address.'
  if (mode === 'signup' && data.password.length < 8) errors.password = 'Use at least 8 characters.'
  if (mode === 'login' && data.password.length === 0) errors.password = 'Enter your password.'
  return errors
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter()
  const id = useId()
  const [showPassword, setShowPassword] = useState(false)
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const isSignup = mode === 'signup'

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
    if (Object.keys(nextErrors).length > 0) return

    setPending(true)
    try {
      if (isSignup) await signUp(data)
      else await signIn({ email: data.email, password: data.password })
      router.push('/dashboard/chat')
    } catch (err) {
      setErrors({
        form:
          err instanceof ApiError && err.code === 'api_not_configured'
            ? 'Authentication isn’t connected to a backend yet. Explore the console in demo mode below.'
            : err instanceof Error
              ? err.message
              : 'Something went wrong. Please try again.',
      })
    } finally {
      setPending(false)
    }
  }

  const fieldClass = (hasError?: string) =>
    cn(
      'h-12 w-full rounded-xl border bg-card px-4 text-base outline-none transition-shadow placeholder:text-muted-foreground/70 focus:ring-4 focus:ring-primary/15 md:text-sm',
      hasError ? 'border-destructive focus:border-destructive' : 'border-input focus:border-primary',
    )

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {isSignup && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-name`} className="text-sm font-medium">
            Full name
          </label>
          <input
            id={`${id}-name`}
            name="name"
            autoComplete="name"
            placeholder="Ada Lovelace"
            className={fieldClass(errors.name)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${id}-name-error` : undefined}
          />
          {errors.name && (
            <p id={`${id}-name-error`} className="text-sm text-destructive">
              {errors.name}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-email`} className="text-sm font-medium">
          Work email
        </label>
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          className={fieldClass(errors.email)}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? `${id}-email-error` : undefined}
        />
        {errors.email && (
          <p id={`${id}-email-error`} className="text-sm text-destructive">
            {errors.email}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label htmlFor={`${id}-password`} className="text-sm font-medium">
            Password
          </label>
          {!isSignup && (
            <a href="#" className="text-sm text-primary hover:underline">
              Forgot password?
            </a>
          )}
        </div>
        <div className="relative">
          <input
            id={`${id}-password`}
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            placeholder={isSignup ? 'At least 8 characters' : '••••••••'}
            className={cn(fieldClass(errors.password), 'pr-12')}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? `${id}-password-error` : undefined}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute top-1/2 right-2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {errors.password && (
          <p id={`${id}-password-error`} className="text-sm text-destructive">
            {errors.password}
          </p>
        )}
      </div>

      {errors.form && (
        <div role="alert" className="rounded-xl border border-highlight/40 bg-highlight/10 px-4 py-3 text-sm leading-relaxed">
          {errors.form}
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="group mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:brightness-110 disabled:opacity-70"
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {isSignup ? 'Create account' : 'Sign in'}
        {!pending && <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
      </button>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>

      <Link
        href="/dashboard/chat"
        className="inline-flex h-12 items-center justify-center rounded-xl border border-border text-sm font-medium transition-colors hover:bg-accent"
      >
        Continue to demo console
      </Link>

      <p className="text-center text-sm text-muted-foreground">
        {isSignup ? 'Already have an account?' : 'New to Arcline?'}{' '}
        <Link href={isSignup ? '/login' : '/signup'} className="font-medium text-primary hover:underline">
          {isSignup ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </form>
  )
}
