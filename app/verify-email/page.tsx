import type { Metadata } from 'next'
import { AuthActions } from '@/components/auth/auth-actions'
import { AuthShell } from '@/components/auth/auth-shell'
export const metadata: Metadata = { title: 'Verify email' }
export default function VerifyEmailPage() {
  return <AuthShell title="Verify your email" subtitle="We’re checking your secure verification link."><AuthActions mode="verify" /></AuthShell>
}
