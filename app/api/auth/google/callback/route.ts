import { NextRequest, NextResponse } from 'next/server'
import { appwriteRequest, SESSION_COOKIE, setSessionCookie } from '@/lib/server/appwrite'

const STATE_COOKIE = 'kyloot_google_oauth_state'
type Session = { secret: string }

function loginError(request: NextRequest) {
  const response = NextResponse.redirect(new URL('/login?error=google', request.url))
  response.cookies.delete(STATE_COOKIE)
  return response
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const expectedState = request.cookies.get(STATE_COOKIE)?.value
  const returnedState = searchParams.get('state')
  const userId = searchParams.get('userId') ?? searchParams.get('tokenId')
  const secret = searchParams.get('secret')

  if (!expectedState || !returnedState || expectedState !== returnedState || !userId || !secret) {
    return loginError(request)
  }

  try {
    const session = await appwriteRequest<Session>('/account/sessions/token', {
      method: 'POST',
      body: { userId, secret },
    })
    await appwriteRequest('/account', { session: session.secret })

    const response = NextResponse.redirect(new URL('/dashboard', request.url))
    setSessionCookie(response, session.secret)
    response.cookies.delete(STATE_COOKIE)
    return response
  } catch {
    return loginError(request)
  }
}
