import { cookies } from 'next/headers'
import { appwriteRequest, SESSION_COOKIE } from './appwrite'

const DATABASE_ID = 'kyloot_core'
const CONVERSATIONS_TABLE = 'conversations'
const MESSAGES_TABLE = 'messages'

type Account = { $id: string; name?: string; email?: string }
type Row = {
  $id: string
  owner_id: string
  conversation_id?: string
  title?: string | null
  preview?: string
  model_id?: string | null
  role?: string
  content?: string
  created_at?: string
  updated_at?: string
  is_archived?: boolean
}
type RowsResponse = { rows?: Row[]; total?: number }

function query(method: string, attribute?: string, values?: unknown[]) {
  return JSON.stringify({
    method,
    ...(attribute ? { attribute } : {}),
    ...(values ? { values } : {}),
  })
}

function listPath(table: string, queries: string[]) {
  const params = new URLSearchParams()
  for (const item of queries) params.append('queries[]', item)
  return `/tablesdb/${DATABASE_ID}/tables/${table}/rows?${params.toString()}`
}

function ownerPermissions(userId: string) {
  const role = `user:${userId}`
  return [`read("${role}")`, `update("${role}")`, `delete("${role}")`]
}

export async function getCurrentAccount(): Promise<{ session: string; account: Account }> {
  const session = (await cookies()).get(SESSION_COOKIE)?.value
  if (!session) throw new Error('AUTH_REQUIRED')
  const account = await appwriteRequest<Account>('/account', { session })
  if (!account?.$id) throw new Error('AUTH_REQUIRED')
  return { session, account }
}

export async function listUserConversations(session: string, userId: string) {
  const result = await appwriteRequest<RowsResponse>(
    listPath(CONVERSATIONS_TABLE, [
      query('equal', 'owner_id', [userId]),
      query('orderDesc', 'created_at'),
      query('limit', undefined, [50]),
    ]),
    { session },
  )
  const rows = result.rows ?? []
  const ids = rows.map((row) => row.$id)
  const counts = new Map<string, number>()
  const previews = new Map<string, string>()
  if (ids.length) {
    const messageResult = await appwriteRequest<RowsResponse>(
      listPath(MESSAGES_TABLE, [
        query('equal', 'owner_id', [userId]),
        query('orderDesc', 'created_at'),
        query('limit', undefined, [500]),
      ]),
      { session },
    )
    for (const message of messageResult.rows ?? []) {
      const conversationId = message.conversation_id ?? ''
      if (ids.includes(conversationId)) {
        counts.set(conversationId, (counts.get(conversationId) ?? 0) + 1)
        if (!previews.has(conversationId)) {
          previews.set(conversationId, (message.content ?? '').slice(0, 180))
        }
      }
    }
  }
  return rows.map((row) => ({
    id: row.$id,
    title: row.title || 'New conversation',
    preview: previews.get(row.$id) ?? '',
    modelId: row.model_id || '',
    messages: counts.get(row.$id) ?? 0,
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  }))
}

export async function createUserConversation(
  session: string,
  userId: string,
  title: string,
  modelId: string,
) {
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  const row = await appwriteRequest<Row>(
    `/tablesdb/${DATABASE_ID}/tables/${CONVERSATIONS_TABLE}/rows`,
    {
      method: 'POST',
      session,
      body: {
        rowId: id,
        data: {
          owner_id: userId,
          title: title.slice(0, 240),
          model_id: modelId,
          is_archived: false,
          created_at: now,
          updated_at: now,
        },
        permissions: ownerPermissions(userId),
      },
    },
  )
  return row.$id
}

export async function getOwnedConversation(session: string, userId: string, conversationId: string) {
  const row = await appwriteRequest<Row>(
    `/tablesdb/${DATABASE_ID}/tables/${CONVERSATIONS_TABLE}/rows/${encodeURIComponent(conversationId)}`,
    { session },
  )
  if (!row || row.owner_id !== userId) throw new Error('CONVERSATION_NOT_FOUND')
  return row
}

export async function listConversationMessages(session: string, userId: string, conversationId: string) {
  const result = await appwriteRequest<RowsResponse>(
    listPath(MESSAGES_TABLE, [
      query('equal', 'owner_id', [userId]),
      query('equal', 'conversation_id', [conversationId]),
      query('orderAsc', 'created_at'),
      query('limit', undefined, [200]),
    ]),
    { session },
  )
  return (result.rows ?? []).map((row) => ({
    id: row.$id,
    role: row.role === 'assistant' ? 'assistant' : 'user',
    parts: [{ type: 'text' as const, text: row.content ?? '' }],
    attachments: Array.isArray((row as Row & { file_ids?: unknown }).file_ids)
      ? ((row as Row & { file_ids?: unknown }).file_ids as unknown[]).filter((id): id is string => typeof id === 'string')
      : [],
    createdAt: row.created_at,
  }))
}

export async function saveConversationMessage(
  session: string,
  userId: string,
  conversationId: string,
  role: 'user' | 'assistant',
  content: string,
  modelId: string,
  fileIds: string[] = [],
) {
  const now = new Date().toISOString()
  const savedRow = await appwriteRequest<Row>(
    `/tablesdb/${DATABASE_ID}/tables/${MESSAGES_TABLE}/rows`,
    {
      method: 'POST',
      session,
      body: {
        rowId: crypto.randomUUID(),
        data: {
          owner_id: userId,
          conversation_id: conversationId,
          role,
          content,
          model_id: modelId,
          file_ids: fileIds,
          created_at: now,
        },
        permissions: ownerPermissions(userId),
      },
    },
  )
  await appwriteRequest(
    `/tablesdb/${DATABASE_ID}/tables/${CONVERSATIONS_TABLE}/rows/${encodeURIComponent(conversationId)}`,
    {
      method: 'PATCH',
      session,
      body: {
        data: {
          updated_at: now,
          ...(role === 'assistant' ? { model_id: modelId } : {}),
        },
      },
    },
  )
  return savedRow.$id
}

export async function deleteOwnedConversation(session: string, userId: string, conversationId: string) {
  await getOwnedConversation(session, userId, conversationId)
  const result = await appwriteRequest<RowsResponse>(
    listPath(MESSAGES_TABLE, [
      query('equal', 'owner_id', [userId]),
      query('equal', 'conversation_id', [conversationId]),
      query('limit', undefined, [200]),
    ]),
    { session },
  )
  for (const row of result.rows ?? []) {
    await appwriteRequest(
      `/tablesdb/${DATABASE_ID}/tables/${MESSAGES_TABLE}/rows/${encodeURIComponent(row.$id)}`,
      { method: 'DELETE', session },
    )
  }
  await appwriteRequest(
    `/tablesdb/${DATABASE_ID}/tables/${CONVERSATIONS_TABLE}/rows/${encodeURIComponent(conversationId)}`,
    { method: 'DELETE', session },
  )
}
