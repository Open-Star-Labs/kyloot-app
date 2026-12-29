import type { Metadata } from 'next'
import { WorkspaceOverview } from '@/components/dashboard/workspace-overview'
import { PageContainer, PageHeader } from '@/components/dashboard/primitives'

export const metadata: Metadata = { title: 'Workspace' }

export default function WorkspacePage() {
  return <PageContainer className="max-w-6xl"><PageHeader title="Workspace" description="Your KYLOOT workspace at a glance." /><WorkspaceOverview /></PageContainer>
}
