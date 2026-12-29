import { cookies } from 'next/headers'
import { appwriteRequest, SESSION_COOKIE } from './appwrite'

const DATABASE_ID = 'kyloot_core'
const TABLE_ID = 'user_memories'
type MemoryRow = { $id: string; owner_id: string; content: string; source: string; is_active: boolean; created_at: string; updated_at: string }
type RowsResponse = { rows?: MemoryRow[] }

function query(method: string, attribute?: string, values?: unknown[]) {
  return JSON.stringify({ method, ...(attribute ? { attribute } : {}), ...(values ? { values } : {}) })
}
function listPath(userId: string) {
  const params = new URLSearchParams()
  params.append('queries[]', query('equal', 'owner_id', [userId]))
  params.append('queries[]', query('orderDesc', 'created_at'))
  params.append('queries[]', query('limit', undefined, [50]))
  return `/tablesdb/${DATABASE_ID}/tables/${TABLE_ID}/rows?${params.toString()}`
}
function ownerPermissions(userId: string) {
  const role = `user:${userId}`
  return [`read("${role}")`, `update("${role}")`, `delete("${role}")`]
}

export async function getMemoryAccount() {
  const session = (await cookies()).get(SESSION_COOKIE)?.value
  if (!session) throw new Error('AUTH_REQUIRED')
  const account = await appwriteRequest<{ $id: string }>('/account', { session })
  if (!account?.$id) throw new Error('AUTH_REQUIRED')
  return { session, userId: account.$id }
}

export async function listMemories(session: string, userId: string) {
  const result = await appwriteRequest<RowsResponse>(listPath(userId), { session })
  return (result.rows ?? []).map((row) => ({
    id: row.$id, content: row.content, source: row.source,
    active: row.is_active, createdAt: row.created_at,
  }))
}

export async function createMemory(session: string, userId: string, content: string) {
  const now = new Date().toISOString()
  const row = await appwriteRequest<MemoryRow>(`/tablesdb/${DATABASE_ID}/tables/${TABLE_ID}/rows`, {
    method: 'POST', session,
    body: {
      rowId: crypto.randomUUID(),
      data: { owner_id: userId, content, source: 'manual', is_active: true, created_at: now, updated_at: now },
      permissions: ownerPermissions(userId),
    },
  })
  return row.$id
}

export async function deleteMemory(session: string, userId: string, memoryId: string) {
  const row = await appwriteRequest<MemoryRow>(
    `/tablesdb/${DATABASE_ID}/tables/${TABLE_ID}/rows/${encodeURIComponent(memoryId)}`, { session },
  )
  if (!row || row.owner_id !== userId) throw new Error('MEMORY_NOT_FOUND')
  await appwriteRequest(
    `/tablesdb/${DATABASE_ID}/tables/${TABLE_ID}/rows/${encodeURIComponent(memoryId)}`,
    { method: 'DELETE', session },
  )
}

export async function loadActiveMemoryContext(session: string, userId: string) {
  const memories = await listMemories(session, userId)
  return memories.filter((memory) => memory.active).slice(0, 12).map((memory) => memory.content)
}
