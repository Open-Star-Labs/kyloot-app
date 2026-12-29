import type { Metadata } from 'next'
import { HistoryList } from '@/components/dashboard/history-list'
import { PageContainer, PageHeader } from '@/components/dashboard/primitives'

export const metadata: Metadata = { title: 'History' }

export default function HistoryPage() {
  return <PageContainer className="max-w-5xl"><PageHeader title="Chat history" description="Find and continue your saved KYLOOT conversations." /><HistoryList /></PageContainer>
}
