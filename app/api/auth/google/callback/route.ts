import { NextRequest, NextResponse } from 'next/server'
import { AppwriteError, appwriteRequest, setSessionCookie } from '@/lib/server/appwrite'

const STATE_COOKIE = 'kyloot_google_oauth_state'
type Session = { secret?: string; expire?: string }

function loginError(request: NextRequest) {
  const response = NextResponse.redirect(new URL('/login?error=google', request.url))
  response.cookies.delete(STATE_COOKIE)
  return response
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const expectedState = request.cookies.get(STATE_COOKIE)?.value
  const returnedState = searchParams.get('state')
  const tokenId = searchParams.get('tokenId')
  const secret = searchParams.get('secret')

  if (!expectedState || !returnedState || expectedState !== returnedState || !tokenId || !secret) {
    // Log only presence/match flags. Never log OAuth state, token ID, or token secret.
    console.error('[google-oauth] callback_validation_failed', {
      hasExpectedState: Boolean(expectedState),
      hasReturnedState: Boolean(returnedState),
      stateMatches: Boolean(expectedState && returnedState && expectedState === returnedState),
      hasTokenId: Boolean(tokenId),
      hasSecret: Boolean(secret),
    })
    return loginError(request)
  }

  try {
    // Appwrite's OAuth callback provides tokenId + secret; createSession expects tokenId.
    const session = await appwriteRequest<Session>('/account/sessions/token', {
      method: 'POST',
      body: { tokenId, secret },
    })

    if (!session?.secret) {
      // Log response field names only; never log session contents or credentials.
      console.error('[google-oauth] session_token_response_missing_secret', {
        responseFields: Object.keys(session ?? {}),
      })
      return loginError(request)
    }

    await appwriteRequest('/account', { session: session.secret })

    const response = NextResponse.redirect(new URL('/dashboard', request.url))
    setSessionCookie(response, session.secret)
    response.cookies.delete(STATE_COOKIE)
    return response
  } catch (error) {
    // Keep diagnostics useful while excluding all request parameters and credentials.
    if (error instanceof AppwriteError) {
      console.error('[google-oauth] appwrite_session_failed', {
        status: error.status,
        type: error.type ?? 'unknown',
      })
    } else {
      console.error('[google-oauth] callback_unexpected_failure', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      })
    }
    return loginError(request)
  }
}
