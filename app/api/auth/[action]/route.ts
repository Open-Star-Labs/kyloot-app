import { NextRequest, NextResponse } from 'next/server'
import { AppwriteError, appwriteRequest, errorResponse, SESSION_COOKIE, setSessionCookie } from '@/lib/server/appwrite'

type Account = { $id: string; name: string; email: string; emailVerification: boolean }
type Session = { secret: string; userId: string }

// Appwrite returns the session secret only to requests made with an API key
// (scope: sessions.write). Without it the secret is an empty string.
async function createEmailSession(email: string, password: string) {
  const session = await appwriteRequest<Session>('/account/sessions/email', {
    method: 'POST', body: { email, password }, useApiKey: true,
  })
  if (!session.secret) {
    throw new AppwriteError('Sign-in is temporarily unavailable. Please try again later.', 502, 'session_secret_missing')
  }
  return session
}

async function sendVerification(origin: string, session: string) {
  try {
    await appwriteRequest('/account/verification', { method: 'POST', session, body: { url: origin + '/verify-email' } })
    return true
  } catch (error) {
    logFailure('verification_email', error)
    return false
  }
}

// Never log request bodies, passwords, secrets or cookies.
function logFailure(phase: string, error: unknown) {
  const known = error instanceof AppwriteError ? error : null
  console.error('[KYLOOT] auth failed', { phase, status: known?.status, type: known?.type ?? 'unexpected_error', message: known?.message?.slice(0, 240) })
}

const MESSAGES: Record<string, string> = {
  user_already_exists: 'An account with this email already exists. Sign in, continue with GitHub, or use “Forgot password” to set a password.',
  user_invalid_credentials: 'Incorrect email or password. If you joined with GitHub, continue with GitHub or use “Forgot password” to set a password.',
  general_rate_limit_exceeded: 'Too many attempts. Please wait a while and try again.',
}

async function readBody(request: NextRequest) {
  try { return await request.json() as Record<string, unknown> } catch { return {} }
}
function text(value: unknown) { return typeof value === 'string' ? value.trim() : '' }
const validEmail = (email: string) => /^\S+@\S+\.\S+$/.test(email)

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params
  const origin = request.headers.get('origin')
  const fetchSite = request.headers.get('sec-fetch-site')
  if ((origin && origin !== request.nextUrl.origin) || fetchSite === 'cross-site') {
    return NextResponse.json({ error: 'Cross-origin requests are not allowed.' }, { status: 403 })
  }
  const body = await readBody(request)
  try {
    if (action === 'signup') {
      const name = text(body.name)
      const email = text(body.email).toLowerCase()
      const password = typeof body.password === 'string' ? body.password : ''
      if (name.length < 2 || name.length > 128 || !validEmail(email) || password.length < 8 || password.length > 256) {
        return NextResponse.json({ error: 'Please enter a valid name, email, and password (at least 8 characters).' }, { status: 400 })
      }
      await appwriteRequest('/account', { method: 'POST', body: { userId: crypto.randomUUID(), name, email, password } })
      let session: Session
      let user: Account
      try {
        session = await createEmailSession(email, password)
        user = await appwriteRequest<Account>('/account', { session: session.secret })
      } catch (error) {
        logFailure('signup_session', error)
        return NextResponse.json(
          { error: 'Your account was created, but we could not sign you in. Please use the sign-in page.', code: 'signed_up_not_signed_in' },
          { status: 502 },
        )
      }
      const verificationSent = await sendVerification(request.nextUrl.origin, session.secret)
      const response = NextResponse.json({ user, verificationSent }, { status: 201 })
      setSessionCookie(response, session.secret)
      return response
    }

    if (action === 'login') {
      const email = text(body.email).toLowerCase()
      const password = typeof body.password === 'string' ? body.password : ''
      if (!validEmail(email) || !password) return NextResponse.json({ error: 'Enter a valid email address and password.' }, { status: 400 })
      const session = await createEmailSession(email, password)
      const user = await appwriteRequest<Account>('/account', { session: session.secret })
      const response = NextResponse.json({ user })
      setSessionCookie(response, session.secret)
      return response
    }

    if (action === 'resend') {
      const session = request.cookies.get(SESSION_COOKIE)?.value
      if (!session) return NextResponse.json({ error: 'Please sign in to request a new verification email.' }, { status: 401 })
      const user = await appwriteRequest<Account>('/account', { session })
      if (user.emailVerification) return NextResponse.json({ message: 'Your email is already verified.' })
      if (!(await sendVerification(request.nextUrl.origin, session))) {
        return NextResponse.json({ error: 'We could not send the email. Please try again later.' }, { status: 502 })
      }
      return NextResponse.json({ message: 'A new verification email is on its way.' })
    }

    if (action === 'recovery') {
      const email = text(body.email).toLowerCase()
      if (!validEmail(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
      await appwriteRequest('/account/recovery', {
        method: 'POST',
        body: { email, url: request.nextUrl.origin + '/reset-password' },
      })
      return NextResponse.json({ message: 'If an account exists for this email, a recovery link is on its way.' })
    }

    if (action === 'verify') {
      const userId = text(body.userId)
      const secret = text(body.secret)
      const session = request.cookies.get(SESSION_COOKIE)?.value
      if (!userId || !secret) return NextResponse.json({ error: 'The verification link is incomplete.' }, { status: 400 })
      if (!session) return NextResponse.json({ error: 'Sign in first, then open the link from your email again.' }, { status: 401 })
      await appwriteRequest('/account/verification', { method: 'PUT', session, body: { userId, secret } })
      return NextResponse.json({ message: 'Your email has been verified.' })
    }

    if (action === 'reset') {
      const userId = text(body.userId)
      const secret = text(body.secret)
      const password = typeof body.password === 'string' ? body.password : ''
      if (!userId || !secret || password.length < 8 || password.length > 256) {
        return NextResponse.json({ error: 'The reset link is invalid or the new password is too short.' }, { status: 400 })
      }
      await appwriteRequest('/account/recovery', { method: 'PUT', body: { userId, secret, password } })
      return NextResponse.json({ message: 'Your password has been updated. You can now sign in.' })
    }
    return NextResponse.json({ error: 'Unknown authentication action.' }, { status: 404 })
  } catch (error) {
    logFailure(action, error)
    const friendly = error instanceof AppwriteError && error.type ? MESSAGES[error.type] : undefined
    if (friendly) {
      const known = error as AppwriteError
      return NextResponse.json({ error: friendly, code: known.type }, { status: known.status })
    }
    return errorResponse(error)
  }
}

export async function GET(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params
  if (action !== 'me') return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  const session = request.cookies.get(SESSION_COOKIE)?.value
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 })
  try {
    const user = await appwriteRequest<Account>('/account', { session })
    return NextResponse.json({ user })
  } catch (error) {
    const response = errorResponse(error)
    response.cookies.delete(SESSION_COOKIE)
    return response
  }
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params
  if (action !== 'logout') return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  const session = request.cookies.get(SESSION_COOKIE)?.value
  const response = NextResponse.json({ message: 'Signed out.' })
  response.cookies.delete(SESSION_COOKIE)
  if (session) {
    try { await appwriteRequest('/account/sessions/current', { method: 'DELETE', session }) } catch { /* Expired remote sessions are already invalid. */ }
  }
  return response
}
