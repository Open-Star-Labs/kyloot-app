import type { Metadata } from 'next'
import { ApiKeys } from '@/components/dashboard/api-keys'
import { PageContainer, PageHeader, Panel } from '@/components/dashboard/primitives'
import { getApiKeys } from '@/lib/api/services'

export const metadata: Metadata = { title: 'API keys' }

export default async function ApiPage() {
  const keys = await getApiKeys()
  return (
    <PageContainer>
      <PageHeader title="API management" description="Create scoped keys and integrate Arcline into your stack in minutes." />
      <ApiKeys initialKeys={keys} />
      <Panel title="Quickstart" description="Send your first request">
        <pre className="overflow-x-auto rounded-b-2xl bg-inverse p-5 font-mono text-[13px] leading-relaxed text-inverse-foreground md:p-6">
          <code>
            {`curl https://api.arcline.ai/v1/chat \\
  -H "Authorization: Bearer $ARCLINE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "anthropic/claude-sonnet-5.5",
    "messages": [{ "role": "user", "content": "Hello, Arcline" }]
  }'`}
          </code>
        </pre>
      </Panel>
    </PageContainer>
  )
}
