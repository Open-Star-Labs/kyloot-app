import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { PageContainer, PageHeader } from '@/components/dashboard/primitives'
import { SettingsForm } from '@/components/dashboard/settings-form'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'

export const metadata: Metadata = { title: 'Settings' }

type AppwriteAccount = {
  name?: string
  email?: string
}

export default async function SettingsPage() {
  const session = (await cookies()).get(SESSION_COOKIE)?.value
  if (!session) redirect('/login')

  const account = await appwriteRequest<AppwriteAccount>('/account', { session })

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="Account settings" description="Manage your profile, appearance, and notification preferences." />
      <SettingsForm account={account} />
    </PageContainer>
  )
}
