const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL

export const isApiConfigured = Boolean(API_BASE_URL)

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError('The Arcline API is not connected yet.', 503, 'api_not_configured')
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init.headers },
  })

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string; code?: string } | null
    throw new ApiError(body?.message ?? res.statusText, res.status, body?.code)
  }

  return res.json() as Promise<T>
}
