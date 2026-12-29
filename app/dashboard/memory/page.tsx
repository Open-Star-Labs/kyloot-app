import type { Metadata } from 'next'
import { MemoryManager } from '@/components/dashboard/memory-manager'
import { PageContainer, PageHeader } from '@/components/dashboard/primitives'

export const metadata: Metadata = { title: 'Memory' }

export default function MemoryPage() {
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="KYLOOT Memory" description="Manage the notes KYLOOT can use to personalize future conversations." />
      <MemoryManager />
    </PageContainer>
  )
}
