import type { Metadata } from 'next'
import { ProviderConnections } from '@/components/dashboard/provider-connections'
import { PageContainer, PageHeader } from '@/components/dashboard/primitives'

export const metadata: Metadata = { title: 'AI Providers' }

export default function ProvidersPage() {
  return <PageContainer className="max-w-5xl"><PageHeader title="AI Providers" description="Bring your own API keys and manage connected AI services." /><ProviderConnections /></PageContainer>
}
