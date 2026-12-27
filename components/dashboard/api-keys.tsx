import type { ApiKey } from '@/lib/api/types'
import { formatDate } from '@/lib/format'
import { Badge, Panel } from './primitives'

export function ApiKeys({ initialKeys }: { initialKeys: ApiKey[] }) {
  return (
    <Panel
      title="API keys"
      description="Secure API key management will be available when the KYLOOT key service is connected."
    >
      <div className="flex flex-col gap-4 p-5 md:p-6">
        <p className="text-sm leading-6 text-muted-foreground">
          This screen does not create, store, or revoke real API keys yet. No secret is generated in your browser.
        </p>
        {initialKeys.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th scope="col" className="px-3 py-3 font-medium">Name</th>
                  <th scope="col" className="px-3 py-3 font-medium">Key prefix</th>
                  <th scope="col" className="px-3 py-3 font-medium">Scope</th>
                  <th scope="col" className="px-3 py-3 font-medium">Created</th>
                  <th scope="col" className="px-3 py-3 font-medium">Last used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {initialKeys.map((key) => (
                  <tr key={key.id}>
                    <td className="px-3 py-3 font-medium">{key.name}</td>
                    <td className="px-3 py-3 font-mono text-xs text-muted-foreground">{key.prefix}••••••••</td>
                    <td className="px-3 py-3"><Badge>{key.scope}</Badge></td>
                    <td className="px-3 py-3 text-muted-foreground">{formatDate(key.createdAt)}</td>
                    <td className="px-3 py-3 text-muted-foreground">{key.lastUsed ? formatDate(key.lastUsed) : 'Never'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border px-5 py-10 text-center">
            <p className="text-sm font-medium">No connected API keys</p>
            <p className="mt-1 text-sm text-muted-foreground">Keys will appear here after secure key storage is implemented.</p>
          </div>
        )}
      </div>
    </Panel>
  )
}
