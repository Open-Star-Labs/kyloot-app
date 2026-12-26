import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { appwriteRequest, errorResponse, SESSION_COOKIE, setSessionCookie } from '@/lib/server/appwrite'

type Account = { $id: string; name: string; email: string; emailVerification: boolean; $createdAt?: string }
type Session = { secret: string; userId: string }
type EmailToken = { $id: string; userId: string; $createdAt?: string; expire?: string }

async function readBody(request: NextRequest) {
  try { return await request.json() as Record<string, unknown> } catch { return {} }
}
function text(value: unknown) { return typeof value === 'string' ? value.trim() : '' }
const validEmail = (email: string) => /^\S+@\S+\.\S+$/.test(email)

function signSignupState(payload: { tokenId: string; requestedUserId: string; tokenUserId: string; tokenCreatedAt: string; email: string }) {
  const key = process.env.APPWRITE_API_KEY?.trim()
  if (!key) throw new Error('Email sign-up is not configured on the server.')
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = createHmac('sha256', key).update(encoded).digest('base64url')
  return encoded + '.' + signature
}
function readSignupState(value: string) {
  const key = process.env.APPWRITE_API_KEY?.trim()
  if (!key) throw new Error('Email sign-up is not configured on the server.')
  const [encoded, supplied] = value.split('.')
  if (!encoded || !supplied) throw new Error('Your sign-up session expired. Please request a new code.')
  const expected = createHmac('sha256', key).update(encoded).digest()
  let actual: Buffer
  try { actual = Buffer.from(supplied, 'base64url') } catch { throw new Error('Your sign-up session is invalid. Please request a new code.') }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new Error('Your sign-up session is invalid. Please request a new code.')
  }
  const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
    tokenId: string; requestedUserId: string; tokenUserId: string; tokenCreatedAt: string; email: string
  }
  const createdAt = Date.parse(payload.tokenCreatedAt)
  if (!payload.tokenId || !payload.requestedUserId || !payload.tokenUserId || !payload.email || !Number.isFinite(createdAt) || Date.now() - createdAt > 15 * 60 * 1000) {
    throw new Error('Your sign-up code has expired. Please request a new one.')
  }
  return payload
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params
  const origin = request.headers.get('origin')
  const fetchSite = request.headers.get('sec-fetch-site')
  if ((origin && origin !== request.nextUrl.origin) || fetchSite === 'cross-site') {
    return NextResponse.json({ error: 'Cross-origin requests are not allowed.' }, { status: 403 })
  }
  const body = await readBody(request)
  try {
    if (action === 'otp-start') {
      const email = text(body.email).toLowerCase()
      if (!validEmail(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
      const userId = crypto.randomUUID()
      const token = await appwriteRequest<EmailToken>('/account/tokens/email', {
        method: 'POST',
        body: { userId, email },
      })
      const state = signSignupState({
        tokenId: token.$id,
        requestedUserId: userId,
        tokenUserId: token.userId,
        tokenCreatedAt: token.$createdAt ?? new Date().toISOString(),
        email,
      })
      return NextResponse.json({ state, expire: token.expire })
    }

    if (action === 'otp-verify') {
      const code = text(body.code).replace(/\s/g, '')
      const state = readSignupState(text(body.state))
      if (!/^\d{6}$/.test(code)) return NextResponse.json({ error: 'Enter the 6-digit code from your email.' }, { status: 400 })

      const session = await appwriteRequest<Session>('/account/sessions/token', {
        method: 'POST',
        body: { tokenId: state.tokenId, secret: code },
        useApiKey: true,
      })
      const user = await appwriteRequest<Account>('/account', { session: session.secret })
      const isExistingAccount = state.tokenUserId !== state.requestedUserId || user.$id !== state.requestedUserId
      // A previous interrupted signup may have created an account without a profile name.
      // Allow that incomplete account to finish setup; do not overwrite a completed account.
      if (isExistingAccount && user.name.trim().length > 0) {
        try { await appwriteRequest('/account/sessions/current', { method: 'DELETE', session: session.secret }) } catch { /* Do not keep a session for an existing account. */ }
        return NextResponse.json({ error: 'An account already exists with this email. Please sign in instead.' }, { status: 409 })
      }
      const response = NextResponse.json({ message: 'Email verified. Complete your account details.' })
      setSessionCookie(response, session.secret)
      return response
    }

    if (action === 'complete-signup') {
      const name = text(body.name)
      const password = typeof body.password === 'string' ? body.password : ''
      const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : ''
      const session = request.cookies.get(SESSION_COOKIE)?.value
      if (!session) return NextResponse.json({ error: 'Your email verification session expired. Please request a new code.' }, { status: 401 })
      if (name.length < 2 || name.length > 128) return NextResponse.json({ error: 'Enter your name (at least 2 characters).' }, { status: 400 })
      if (password.length < 8 || password.length > 256) return NextResponse.json({ error: 'Use a password between 8 and 256 characters.' }, { status: 400 })
      if (password !== confirmPassword) return NextResponse.json({ error: 'The passwords do not match.' }, { status: 400 })

      await appwriteRequest('/account/name', { method: 'PATCH', session, body: { name } })
      await appwriteRequest('/account/password', { method: 'PATCH', session, body: { password } })
      const user = await appwriteRequest<Account>('/account', { session })
      return NextResponse.json({ user, message: 'Your KYLOOT account is ready.' }, { status: 201 })
    }

    if (action === 'login') {
      const email = text(body.email).toLowerCase()
      const password = typeof body.password === 'string' ? body.password : ''
      if (!validEmail(email) || !password) return NextResponse.json({ error: 'Enter a valid email address and password.' }, { status: 400 })
      const session = await appwriteRequest<Session>('/account/sessions/email', { method: 'POST', body: { email, password }, useApiKey: true })
      const user = await appwriteRequest<Account>('/account', { session: session.secret })
      const response = NextResponse.json({ user })
      setSessionCookie(response, session.secret)
      return response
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
      if (!session) return NextResponse.json({ error: 'Please sign in again before verifying your email.' }, { status: 401 })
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
