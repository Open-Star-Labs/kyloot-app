import type { Metadata } from 'next'
import { ApiKeys } from '@/components/dashboard/api-keys'
import { PageContainer, PageHeader, Panel } from '@/components/dashboard/primitives'
import { getApiKeys } from '@/lib/api/services'

export const metadata: Metadata = { title: 'API keys' }

export default async function ApiPage() {
  const keys = await getApiKeys()
  return (
    <PageContainer>
      <PageHeader title="API management" description="API key management will be enabled once secure key storage is connected." />
      <ApiKeys initialKeys={keys} />
      <Panel title="API request example" description="Illustrative request format only; the KYLOOT inference endpoint is not live yet.">
        <pre className="overflow-x-auto rounded-b-2xl bg-inverse p-5 font-mono text-[13px] leading-relaxed text-inverse-foreground md:p-6">
          <code>
            {`curl https://YOUR_KYLOOT_API_HOST/v1/chat \\\
  -H "Authorization: Bearer $KYLOOT_API_KEY" \\\
  -H "Content-Type: application/json" \\\
  -d '{
    "model": "anthropic/claude-sonnet-5.5",
    "messages": [{ "role": "user", "content": "Hello, KYLOOT" }]
  }'`}
          </code>
        </pre>
      </Panel>
    </PageContainer>
  )
}
