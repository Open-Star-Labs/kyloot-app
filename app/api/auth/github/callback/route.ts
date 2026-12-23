import { NextRequest, NextResponse } from 'next/server'
import { AppwriteError, appwriteRequest, setSessionCookie } from '@/lib/server/appwrite'

const STATE_COOKIE = 'kyloot_github_oauth_state'
type Session = { secret: string }

function loginError(request: NextRequest, reason: string) {
  const url = new URL('/login', request.url)
  url.searchParams.set('error', 'github')
  url.searchParams.set('reason', reason)
  const response = NextResponse.redirect(url)
  response.cookies.delete(STATE_COOKIE)
  return response
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const expectedState = request.cookies.get(STATE_COOKIE)?.value
  const returnedState = searchParams.get('state')
  const tokenId = searchParams.get('tokenId')
  const secret = searchParams.get('secret')

  if (!expectedState || !returnedState || expectedState !== returnedState) {
    return loginError(request, 'state_mismatch')
  }
  if (!tokenId || !secret) {
    return loginError(request, 'missing_parameters')
  }

  let phase: 'token_exchange' | 'account_check' = 'token_exchange'
  try {
    // Appwrite SSR requires a server API key with the sessions.write scope
    // when the server exchanges an OAuth token for a session.
    const session = await appwriteRequest<Session>('/account/sessions/token', {
      method: 'POST',
      body: { tokenId, secret },
      useApiKey: true,
    })

    if (!session.secret) {
      throw new AppwriteError('Appwrite did not return a session secret.', 502, 'session_secret_missing')
    }

    phase = 'account_check'
    await appwriteRequest('/account', { session: session.secret })

    const response = NextResponse.redirect(new URL('/dashboard', request.url))
    setSessionCookie(response, session.secret)
    response.cookies.delete(STATE_COOKIE)
    return response
  } catch (error) {
    // Safe diagnostics only: never log OAuth query parameters, secrets, or cookies.
    console.error('[KYLOOT] GitHub OAuth failed', {
      phase,
      status: error instanceof AppwriteError ? error.status : undefined,
      type: error instanceof AppwriteError ? error.type : 'unexpected_error',
      message: error instanceof AppwriteError ? error.message : 'Unexpected authentication error',
    })
    return loginError(request, 'session_creation_failed')
  }
}
