import { apiFetch } from './client'

export type SignInInput = { email: string; password: string }
export type SignUpInput = SignInInput & { name: string }
export type Session = { user: { id: string; name: string; email: string } }

export function signIn(input: SignInInput) {
  return apiFetch<Session>('/v1/auth/sign-in', { method: 'POST', body: JSON.stringify(input) })
}

export function signUp(input: SignUpInput) {
  return apiFetch<Session>('/v1/auth/sign-up', { method: 'POST', body: JSON.stringify(input) })
}
