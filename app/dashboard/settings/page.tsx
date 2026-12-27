import type { Metadata } from 'next'
import { PageContainer, PageHeader } from '@/components/dashboard/primitives'
import { SettingsForm } from '@/components/dashboard/settings-form'
import { requireAccount } from '@/lib/server/account'

export const metadata: Metadata = { title: 'Settings' }

export default async function SettingsPage() {
  const account = await requireAccount()
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="Account settings" description="Manage your profile, appearance, and notification preferences." />
      <SettingsForm account={account} />
    </PageContainer>
  )
}
