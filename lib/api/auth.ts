export type AuthUser = { $id: string; name: string; email: string; emailVerification: boolean }
type AuthResponse = { user: AuthUser; verificationSent?: boolean }
type MessageResponse = { message: string }

async function authRequest<T>(action: string, method: 'GET' | 'POST' | 'DELETE', body?: unknown): Promise<T> {
  const response = await fetch('/api/auth/' + action, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  })
  const payload = await response.json().catch(() => ({})) as { error?: string }
  if (!response.ok) throw new Error(payload.error ?? 'Authentication failed. Please try again.')
  return payload as T
}
export const signIn = (input: { email: string; password: string }) => authRequest<AuthResponse>('login', 'POST', input)
export const signUp = (input: { name: string; email: string; password: string }) => authRequest<AuthResponse>('signup', 'POST', input)
export const getCurrentUser = () => authRequest<AuthResponse>('me', 'GET')
export const signOut = () => authRequest<MessageResponse>('logout', 'DELETE')
export const requestPasswordRecovery = (email: string) => authRequest<MessageResponse>('recovery', 'POST', { email })
export const verifyEmail = (userId: string, secret: string) => authRequest<MessageResponse>('verify', 'POST', { userId, secret })
export const resendVerification = () => authRequest<MessageResponse>('resend', 'POST')
export const resetPassword = (userId: string, secret: string, password: string) => authRequest<MessageResponse>('reset', 'POST', { userId, secret, password })
