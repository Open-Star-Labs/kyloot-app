import { NextResponse } from 'next/server'
import { appwriteRequest } from '@/lib/server/appwrite'
import { getMemoryAccount } from '@/lib/server/memory-store'

export const runtime = 'nodejs'
const DATABASE = 'kyloot_core'
const TABLE = 'usage_events'

type UsageRow = { $id: string; model_id: string; provider?: string; input_tokens?: number; output_tokens?: number; status: string; created_at: string }
type RowsResponse = { rows?: UsageRow[] }

export async function GET() {
  try {
    const { userId } = await getMemoryAccount()
    const key = process.env.APPWRITE_API_KEY
    if (!key) throw new Error('APPWRITE_ADMIN_KEY_MISSING')
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const params = new URLSearchParams()
    params.append('queries[]', JSON.stringify({ method: 'equal', attribute: 'owner_id', values: [userId] }))
    params.append('queries[]', JSON.stringify({ method: 'greaterThanEqual', attribute: 'created_at', values: [since] }))
    params.append('queries[]', JSON.stringify({ method: 'orderAsc', attribute: 'created_at' }))
    params.append('queries[]', JSON.stringify({ method: 'limit', values: [500] }))
    const result = await appwriteRequest<RowsResponse>(`/tablesdb/${DATABASE}/tables/${TABLE}/rows?${params.toString()}`, { apiKey: key })
    const rows = result.rows ?? []
    const byDay = new Map<string, { date: string; inputTokens: number; outputTokens: number; totalTokens: number }>()
    const byProvider = new Map<string, number>()
    for (const row of rows) {
      const date = row.created_at.slice(0, 10)
      const inputTokens = Math.max(0, Number(row.input_tokens ?? 0))
      const outputTokens = Math.max(0, Number(row.output_tokens ?? 0))
      const day = byDay.get(date) ?? { date, inputTokens: 0, outputTokens: 0, totalTokens: 0 }
      day.inputTokens += inputTokens
      day.outputTokens += outputTokens
      day.totalTokens += inputTokens + outputTokens
      byDay.set(date, day)
      const provider = row.provider ?? 'unknown'
      byProvider.set(provider, (byProvider.get(provider) ?? 0) + inputTokens + outputTokens)
    }
    return NextResponse.json({
      totalInputTokens: rows.reduce((sum, row) => sum + Number(row.input_tokens ?? 0), 0),
      totalOutputTokens: rows.reduce((sum, row) => sum + Number(row.output_tokens ?? 0), 0),
      totalRequests: rows.length,
      estimatedRequests: rows.filter((row) => row.status === 'estimated').length,
      daily: Array.from(byDay.values()),
      providers: Array.from(byProvider.entries()).map(([provider, tokens]) => ({ provider, tokens })),
    })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : 'Token usage is unavailable.' }, { status })
  }
}
