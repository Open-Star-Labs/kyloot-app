import { Plus } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { HistoryList } from '@/components/dashboard/history-list'
import { buttonStyles, PageContainer, PageHeader } from '@/components/dashboard/primitives'
import { getConversations } from '@/lib/api/services'

export const metadata: Metadata = { title: 'Conversation history' }

export default async function HistoryPage() {
  const conversations = await getConversations()
  return (
    <PageContainer>
      <PageHeader
        title="Conversation history"
        description="Search and revisit every conversation across your workspace."
        actions={
          <Link href="/dashboard/chat" className={buttonStyles.primary}>
            <Plus className="size-4" aria-hidden="true" />
            New chat
          </Link>
        }
      />
      <HistoryList conversations={conversations} />
    </PageContainer>
  )
}
