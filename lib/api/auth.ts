export type AuthUser = { $id: string; name: string; email: string; emailVerification: boolean }
type AuthResponse = { user: AuthUser; verificationSent?: boolean }
type MessageResponse = { message: string }
type OtpStartResponse = { state: string; expire?: string }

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
export const startEmailSignup = (email: string) => authRequest<OtpStartResponse>('otp-start', 'POST', { email })
export const verifyEmailSignupCode = (state: string, code: string) => authRequest<MessageResponse>('otp-verify', 'POST', { state, code })
export const completeEmailSignup = (input: { name: string; password: string; confirmPassword: string }) => authRequest<AuthResponse>('complete-signup', 'POST', input)
export const getCurrentUser = () => authRequest<AuthResponse>('me', 'GET')
export const signOut = () => authRequest<MessageResponse>('logout', 'DELETE')
export const requestPasswordRecovery = (email: string) => authRequest<MessageResponse>('recovery', 'POST', { email })
export const verifyEmail = (userId: string, secret: string) => authRequest<MessageResponse>('verify', 'POST', { userId, secret })
export const resetPassword = (userId: string, secret: string, password: string) => authRequest<MessageResponse>('reset', 'POST', { userId, secret, password })
