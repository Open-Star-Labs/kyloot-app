import type { Metadata } from 'next'
import { AuthForm } from '@/components/auth/auth-form'
import { AuthShell } from '@/components/auth/auth-shell'

export const metadata: Metadata = { title: 'Create account' }

export default function SignupPage() {
  return (
    <AuthShell title="Create your account" subtitle="2 million free tokens. No credit card required.">
      <AuthForm mode="signup" />
    </AuthShell>
  )
}
