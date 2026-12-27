import type { Metadata } from 'next'
import { Sidebar } from '@/components/dashboard/sidebar'
import { Topbar } from '@/components/dashboard/topbar'
import { requireAccount } from '@/lib/server/account'

export const metadata: Metadata = { title: { default: 'Workspace', template: '%s · KYLOOT' } }

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const account = await requireAccount()

  return (
    <div className="flex min-h-dvh bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar account={account} />
        <main className="flex-1">{children}</main>
      </div>
    </div>
  )
}
