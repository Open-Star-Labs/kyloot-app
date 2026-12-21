import type { Metadata } from 'next'
import { AuthActions } from '@/components/auth/auth-actions'
import { AuthShell } from '@/components/auth/auth-shell'
export const metadata: Metadata = { title: 'Choose a new password' }
export default function ResetPasswordPage() {
  return <AuthShell title="Choose a new password" subtitle="Use at least 8 characters for your new password."><AuthActions mode="reset" /></AuthShell>
}
