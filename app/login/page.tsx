import type { Metadata } from 'next'
import { AuthForm } from '@/components/auth/auth-form'
import { AuthShell } from '@/components/auth/auth-shell'

export const metadata: Metadata = { title: 'Sign in' }

export default function LoginPage() {
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your Arcline workspace.">
      <AuthForm mode="login" />
    </AuthShell>
  )
}
