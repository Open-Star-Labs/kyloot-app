import { NextRequest, NextResponse } from 'next/server'
import { appwriteRequest, errorResponse, SESSION_COOKIE, setSessionCookie } from '@/lib/server/appwrite'

type Account = { $id: string; name: string; email: string; emailVerification: boolean }
type Session = { secret: string; userId: string }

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
      const session = await appwriteRequest<Session>('/account/sessions/email', { method: 'POST', body: { email, password }, apiKey: process.env.APPWRITE_API_KEY })
      const user = await appwriteRequest<Account>('/account', { session: session.secret })
      let verificationSent = false
      try {
        await appwriteRequest('/account/verification', {
          method: 'POST', session: session.secret,
          body: { url: request.nextUrl.origin + '/verify-email' },
        })
        verificationSent = true
      } catch { /* Account/session remain valid if email delivery is not configured yet. */ }
      const response = NextResponse.json({ user, verificationSent }, { status: 201 })
      setSessionCookie(response, session.secret)
      return response
    }

    if (action === 'login') {
      const email = text(body.email).toLowerCase()
      const password = typeof body.password === 'string' ? body.password : ''
      if (!validEmail(email) || !password) return NextResponse.json({ error: 'Enter a valid email address and password.' }, { status: 400 })
      const session = await appwriteRequest<Session>('/account/sessions/email', { method: 'POST', body: { email, password }, apiKey: process.env.APPWRITE_API_KEY })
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
