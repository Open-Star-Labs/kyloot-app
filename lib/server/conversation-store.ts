import { appwriteRequest } from './appwrite'

const DATABASE = 'kyloot_core'
const CONVERSATIONS = 'conversations'
const MESSAGES = 'messages'

type ConversationRow = {
  $id: string
  owner_id: string
  title?: string
  model_id?: string
  is_archived: boolean
  created_at: string
  updated_at: string
}
type MessageRow = {
  $id: string
  owner_id: string
  conversation_id: string
  role: 'user' | 'assistant'
  content: string
  model_id?: string
  created_at: string
}
type Rows<T> = { rows?: T[] }

function query(method: string, attribute?: string, values?: unknown[]) {
  return JSON.stringify({ method, ...(attribute ? { attribute } : {}), ...(values ? { values } : {}) })
}
function ownerPermissions(userId: string) {
  const role = `user:${userId}`
  return [`read("${role}")`, `update("${role}")`, `delete("${role}")`]
}
function rowsPath(table: string, queries: string[]) {
  const params = new URLSearchParams()
  for (const item of queries) params.append('queries[]', item)
  return `/tablesdb/${DATABASE}/tables/${table}/rows?${params.toString()}`
}

export async function listConversations(session: string, userId: string) {
  const result = await appwriteRequest<Rows<ConversationRow>>(
    rowsPath(CONVERSATIONS, [
      query('equal', 'owner_id', [userId]),
      query('equal', 'is_archived', [false]),
      query('orderDesc', 'updated_at'),
      query('limit', undefined, [100]),
    ]),
    { session },
  )
  return (result.rows ?? []).map((row) => ({
    id: row.$id, title: row.title || 'New conversation', modelId: row.model_id || '',
    createdAt: row.created_at, updatedAt: row.updated_at,
  }))
}

export async function createConversation(session: string, userId: string, modelId: string, title = 'New conversation') {
  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  await appwriteRequest(`/tablesdb/${DATABASE}/tables/${CONVERSATIONS}/rows`, {
    method: 'POST', session,
    body: {
      rowId: id,
      data: { owner_id: userId, title: title.slice(0, 240), model_id: modelId.slice(0, 120), is_archived: false, created_at: now, updated_at: now },
      permissions: ownerPermissions(userId),
    },
  })
  return id
}

export async function getConversation(session: string, userId: string, conversationId: string) {
  const row = await appwriteRequest<ConversationRow>(
    `/tablesdb/${DATABASE}/tables/${CONVERSATIONS}/rows/${encodeURIComponent(conversationId)}`, { session },
  )
  if (!row || row.owner_id !== userId || row.is_archived) throw new Error('CONVERSATION_NOT_FOUND')
  const result = await appwriteRequest<Rows<MessageRow>>(
    rowsPath(MESSAGES, [
      query('equal', 'owner_id', [userId]),
      query('equal', 'conversation_id', [conversationId]),
      query('orderAsc', 'created_at'),
      query('limit', undefined, [200]),
    ]),
    { session },
  )
  return {
    id: row.$id, title: row.title || 'New conversation', modelId: row.model_id || '',
    messages: (result.rows ?? []).map((message) => ({
      id: message.$id, role: message.role, content: message.content, createdAt: message.created_at,
    })),
  }
}

export async function saveConversationMessage(session: string, userId: string, conversationId: string, role: 'user' | 'assistant', content: string, modelId: string, messageId?: string) {
  const now = new Date().toISOString()
  await appwriteRequest(`/tablesdb/${DATABASE}/tables/${MESSAGES}/rows`, {
    method: 'POST', session,
    body: {
      rowId: messageId && /^[a-zA-Z0-9._-]{1,36}$/.test(messageId) ? messageId : crypto.randomUUID(),
      data: {
        owner_id: userId, conversation_id: conversationId, role,
        content: content.slice(0, 40000), model_id: modelId.slice(0, 120), created_at: now,
      },
      permissions: ownerPermissions(userId),
    },
  })
  const title = role === 'user' ? content.replace(/\s+/g, ' ').trim().slice(0, 72) : undefined
  await appwriteRequest(
    `/tablesdb/${DATABASE}/tables/${CONVERSATIONS}/rows/${encodeURIComponent(conversationId)}`,
    { method: 'PATCH', session, body: { data: { ...(title ? { title } : {}), model_id: modelId.slice(0, 120), updated_at: now } } },
  )
}


export async function editConversationMessage(session: string, userId: string, conversationId: string, messageId: string, content: string) {
  const conversation = await getConversation(session, userId, conversationId)
  const targetIndex = conversation.messages.findIndex((message) => message.id === messageId && message.role === 'user')
  if (targetIndex < 0) throw new Error('MESSAGE_NOT_FOUND')
  const rows = conversation.messages.slice(targetIndex)
  for (const message of rows.slice(1)) {
    await appwriteRequest(`/tablesdb/${DATABASE}/tables/${MESSAGES}/rows/${encodeURIComponent(message.id)}`, { method: 'DELETE', session })
  }
  await appwriteRequest(
    `/tablesdb/${DATABASE}/tables/${MESSAGES}/rows/${encodeURIComponent(messageId)}`,
    { method: 'PATCH', session, body: { data: { content: content.slice(0, 40000) } } },
  )
  const now = new Date().toISOString()
  await appwriteRequest(
    `/tablesdb/${DATABASE}/tables/${CONVERSATIONS}/rows/${encodeURIComponent(conversationId)}`,
    { method: 'PATCH', session, body: { data: { title: content.replace(/\\s+/g, ' ').trim().slice(0, 72), updated_at: now } } },
  )
}

export async function deleteConversation(session: string, userId: string, conversationId: string) {
  await getConversation(session, userId, conversationId)
  const result = await appwriteRequest<Rows<MessageRow>>(
    rowsPath(MESSAGES, [
      query('equal', 'owner_id', [userId]),
      query('equal', 'conversation_id', [conversationId]),
      query('limit', undefined, [200]),
    ]),
    { session },
  )
  for (const message of result.rows ?? []) {
    await appwriteRequest(`/tablesdb/${DATABASE}/tables/${MESSAGES}/rows/${encodeURIComponent(message.$id)}`, { method: 'DELETE', session })
  }
  await appwriteRequest(`/tablesdb/${DATABASE}/tables/${CONVERSATIONS}/rows/${encodeURIComponent(conversationId)}`, { method: 'DELETE', session })
}
