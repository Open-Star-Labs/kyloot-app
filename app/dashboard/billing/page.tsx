import type { Metadata } from 'next'
import { PageContainer, PageHeader, Panel } from '@/components/dashboard/primitives'
import { isApiConfigured } from '@/lib/api/services'

export const metadata: Metadata = { title: 'Billing' }

export default async function BillingPage() {
  if (!isApiConfigured) {
    return (
      <PageContainer>
        <PageHeader title="Billing" description="Billing controls will appear here when the payment service is connected." />
        <Panel title="Billing is not connected">
          <p className="p-6 text-sm leading-6 text-muted-foreground">
            No plan, payment method, or invoice is active in KYLOOT yet. This page will show real billing information after secure billing integration is complete.
          </p>
        </Panel>
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <PageHeader title="Billing" description="Your live billing service is connected." />
      <Panel title="Billing service connected">
        <p className="p-6 text-sm leading-6 text-muted-foreground">
          Billing records are available through the connected service. Plan changes and payment management will be enabled after their secure workflows are implemented.
        </p>
      </Panel>
    </PageContainer>
  )
}
