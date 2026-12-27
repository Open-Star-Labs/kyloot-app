import { NextRequest, NextResponse } from 'next/server'
import { appwriteConfig } from '@/lib/server/appwrite'

const STATE_COOKIE = 'kyloot_google_oauth_state'

export async function GET(request: NextRequest) {
  try {
    const { endpoint, projectId } = appwriteConfig()
    const state = crypto.randomUUID()
    const origin = request.nextUrl.origin
    const success = new URL('/api/auth/google/callback', origin)
    const failure = new URL('/login?error=google', origin)
    const authorizationUrl = new URL(endpoint + '/account/tokens/oauth2/google')
    authorizationUrl.searchParams.set('project', projectId)
    authorizationUrl.searchParams.set('success', success.toString())
    authorizationUrl.searchParams.set('failure', failure.toString())
    // Appwrite returns this state on both success and failure redirects.
    authorizationUrl.searchParams.set('state', state)

    const response = NextResponse.redirect(authorizationUrl)
    response.cookies.set(STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 10 * 60,
    })
    return response
  } catch {
    return NextResponse.redirect(new URL('/login?error=google', request.url))
  }
}
