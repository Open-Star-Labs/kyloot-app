import type { Metadata } from 'next'
import { TokenUsage } from '@/components/dashboard/token-usage'
import { PageContainer, PageHeader } from '@/components/dashboard/primitives'

export const metadata: Metadata = { title: 'Token Usage' }

export default function UsagePage() {
  return <PageContainer className="max-w-6xl"><PageHeader title="Token Usage" description="Track your AI token consumption and provider activity." /><TokenUsage /></PageContainer>
}
