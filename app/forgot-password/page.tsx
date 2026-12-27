import type { Metadata } from 'next'
import { AuthActions } from '@/components/auth/auth-actions'
import { AuthShell } from '@/components/auth/auth-shell'
export const metadata: Metadata = { title: 'Password recovery' }
export default function ForgotPasswordPage() {
  return <AuthShell title="Reset your password" subtitle="Enter your email and we’ll send a secure recovery link."><AuthActions mode="forgot" /></AuthShell>
}
