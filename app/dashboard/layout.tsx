import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { Sidebar } from '@/components/dashboard/sidebar'
import { Topbar } from '@/components/dashboard/topbar'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'

export const metadata: Metadata = { title: { default: 'Workspace', template: '%s · KYLOOT' } }

type AppwriteAccount = {
  name?: string
  email?: string
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies()
  const session = cookieStore.get(SESSION_COOKIE)?.value
  if (!session) redirect('/login')

  let account: AppwriteAccount
  try {
    account = await appwriteRequest<AppwriteAccount>('/account', { session })
  } catch {
    redirect('/login')
  }

  const accountName = account.name?.trim() || account.email?.trim() || 'Personal workspace'
  const accountInitials = (account.name?.trim() || account.email?.trim() || 'KY')
    .split(/[\\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'KY'

  return (
    <div className="flex min-h-dvh bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar accountName={accountName} accountInitials={accountInitials} />
        <main className="flex-1">{children}</main>
      </div>
    </div>
  )
}
