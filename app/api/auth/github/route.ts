import { NextRequest, NextResponse } from 'next/server'
import { AppwriteError, appwriteConfig } from '@/lib/server/appwrite'

const STATE_COOKIE = 'kyloot_github_oauth_state'

export async function GET(request: NextRequest) {
  try {
    const { endpoint, projectId } = appwriteConfig()
    const state = crypto.randomUUID()
    const origin = request.nextUrl.origin
    const success = new URL('/api/auth/github/callback', origin)
    const failure = new URL('/login?error=github&reason=provider_failed', origin)
    const authorizationUrl = new URL(endpoint + '/account/tokens/oauth2/github')
    authorizationUrl.searchParams.set('project', projectId)
    authorizationUrl.searchParams.set('success', success.toString())
    authorizationUrl.searchParams.set('failure', failure.toString())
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
  } catch (error) {
    console.error('[KYLOOT] GitHub OAuth start failed', {
      status: error instanceof AppwriteError ? error.status : undefined,
      type: error instanceof AppwriteError ? error.type : 'unexpected_error',
    })
    return NextResponse.redirect(new URL('/login?error=github&reason=start_failed', request.url))
  }
}
