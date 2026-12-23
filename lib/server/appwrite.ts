import { NextResponse } from 'next/server'

// KYLOOT's Appwrite project is hosted in Frankfurt (FRA). Cloud API calls
// must use the project's regional endpoint, not the global console endpoint.
const APPWRITE_REGION = 'fra'
const configuredEndpoint = process.env.APPWRITE_ENDPOINT?.trim()
const endpoint = (configuredEndpoint || `https://${APPWRITE_REGION}.cloud.appwrite.io/v1`)
  .replace(/^https:\/\/cloud\.appwrite\.io(?=\/|$)/i, `https://${APPWRITE_REGION}.cloud.appwrite.io`)
  .replace(/\/+$/, '')
const projectId = process.env.APPWRITE_PROJECT_ID
export const SESSION_COOKIE = 'kyloot_session'

export class AppwriteError extends Error {
  constructor(message: string, public status: number, public type?: string) {
    super(message)
    this.name = 'AppwriteError'
  }
}

export function appwriteConfig() {
  if (!endpoint || !projectId) throw new AppwriteError('Authentication is not configured on the server.', 503, 'auth_not_configured')
  return { endpoint, projectId }
}

export async function appwriteRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; session?: string; useApiKey?: boolean } = {},
): Promise<T> {
  const config = appwriteConfig()
  const apiKey = options.useApiKey ? process.env.APPWRITE_API_KEY?.trim() : undefined

  if (options.useApiKey && !apiKey) {
    throw new AppwriteError('Server-side session creation is not configured. Add APPWRITE_API_KEY to the server environment.', 503, 'auth_not_configured')
  }

  const response = await fetch(`${config.endpoint}${path}`, {
    method: options.method ?? 'GET',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-Project': config.projectId,
      ...(apiKey ? { 'X-Appwrite-Key': apiKey } : {}),
      ...(options.session ? { 'X-Appwrite-Session': options.session } : {}),
    },
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = payload as { message?: string; type?: string }
    throw new AppwriteError(error.message ?? 'The authentication request failed.', response.status, error.type)
  }
  return payload as T
}

export function errorResponse(error: unknown) {
  const known = error instanceof AppwriteError ? error : null
  return NextResponse.json(
    { error: known?.message ?? 'Something went wrong. Please try again.', code: known?.type ?? 'internal_error' },
    { status: known?.status ?? 500 },
  )
}

export function setSessionCookie(response: NextResponse, secret: string) {
  response.cookies.set(SESSION_COOKIE, secret, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  })
}
