import type { Metadata } from 'next'
import { ModelBrowser } from '@/components/dashboard/model-browser'
import { PageContainer, PageHeader } from '@/components/dashboard/primitives'

export const metadata: Metadata = { title: 'Models' }

export default function ModelsPage() {
  return (
    <PageContainer>
      <PageHeader
        title="Models"
        description="Choose the default model for your workspace, compare capabilities, and jump straight into a conversation."
      />
      <ModelBrowser />
    </PageContainer>
  )
}
