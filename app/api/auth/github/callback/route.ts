import { NextRequest, NextResponse } from 'next/server'
import { AppwriteError, appwriteRequest, setSessionCookie } from '@/lib/server/appwrite'

const STATE_COOKIE = 'kyloot_github_oauth_state'
type Session = { secret?: string; expire?: string }

function loginError(request: NextRequest) {
  const response = NextResponse.redirect(new URL('/login?error=github', request.url))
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
    console.error('[github-oauth] callback_validation_failed', {
      hasExpectedState: Boolean(expectedState),
      hasReturnedState: Boolean(returnedState),
      stateMatches: Boolean(expectedState && returnedState && expectedState === returnedState),
      hasTokenId: Boolean(tokenId),
      hasSecret: Boolean(secret),
    })
    return loginError(request)
  }

  try {
    const apiKey = process.env.APPWRITE_API_KEY
    if (!apiKey) {
      console.error('[github-oauth] missing_server_api_key')
      return loginError(request)
    }

    // Server-side session creation must use an Appwrite API key with sessions.write.
    // This ensures Appwrite returns the session secret for the secure HTTP-only cookie.
    const session = await appwriteRequest<Session>('/account/sessions/token', {
      method: 'POST',
      body: { tokenId, secret },
      apiKey,
    })

    if (!session?.secret) {
      console.error('[github-oauth] session_token_response_missing_secret', {
        hasSecretField: Object.prototype.hasOwnProperty.call(session ?? {}, 'secret'),
        hasNonEmptySecret: Boolean(session?.secret),
      })
      return loginError(request)
    }

    await appwriteRequest('/account', { session: session.secret })

    const response = NextResponse.redirect(new URL('/dashboard', request.url))
    setSessionCookie(response, session.secret)
    response.cookies.delete(STATE_COOKIE)
    return response
  } catch (error) {
    if (error instanceof AppwriteError) {
      console.error('[github-oauth] appwrite_session_failed', {
        status: error.status,
        type: error.type ?? 'unknown',
      })
    } else {
      console.error('[github-oauth] callback_unexpected_failure', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      })
    }
    return loginError(request)
  }
}
