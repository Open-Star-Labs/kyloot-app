import type { Metadata } from 'next'
import { ModelsCatalog } from '@/components/dashboard/models-catalog'
import { PageContainer, PageHeader } from '@/components/dashboard/primitives'

export const metadata: Metadata = { title: 'Models' }

export default function ModelsPage() {
  return <PageContainer className="max-w-6xl"><PageHeader title="Model library" description="Explore the models currently listed in KYLOOT and see which providers are available." /><ModelsCatalog /></PageContainer>
}
