import type { Metadata } from 'next'
import { ProviderConnections } from '@/components/dashboard/provider-connections'
import { PageContainer, PageHeader } from '@/components/dashboard/primitives'

export const metadata: Metadata = { title: 'AI Providers' }

export default function ProvidersPage() {
  return <PageContainer className="max-w-5xl"><PageHeader title="API Connections" description="Add, verify and manage provider API keys for your KYLOOT workspace." /><ProviderConnections /></PageContainer>
}
