import { NextResponse } from 'next/server'
import { appwriteRequest } from '@/lib/server/appwrite'
import { getConversation } from '@/lib/server/conversation-store'
import { getMemoryAccount } from '@/lib/server/memory-store'

export const runtime = 'nodejs'
const DATABASE = 'kyloot_core'
const TABLE = 'message_feedback'
type FeedbackRow = { $id: string; owner_id: string; message_id: string; conversation_id: string; rating: 'up' | 'down' }
type Rows<T> = { rows?: T[] }

function ownerPermissions(userId: string) {
  const role = `user:${userId}`
  return [`read("${role}")`, `update("${role}")`, `delete("${role}")`]
}

export async function GET(request: Request) {
  try {
    const { session, userId } = await getMemoryAccount()
    const conversationId = new URL(request.url).searchParams.get('conversationId')
    if (!conversationId) return NextResponse.json({ error: 'Conversation is required.' }, { status: 400 })
    await getConversation(session, userId, conversationId)
    const params = new URLSearchParams()
    params.append('queries[]', JSON.stringify({ method: 'equal', attribute: 'owner_id', values: [userId] }))
    params.append('queries[]', JSON.stringify({ method: 'equal', attribute: 'conversation_id', values: [conversationId] }))
    params.append('queries[]', JSON.stringify({ method: 'limit', values: [200] }))
    const result = await appwriteRequest<Rows<FeedbackRow>>(
      `/tablesdb/${DATABASE}/tables/${TABLE}/rows?${params.toString()}`, { session },
    )
    return NextResponse.json({ feedback: Object.fromEntries((result.rows ?? []).map((row) => [row.message_id, row.rating])) })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : 'Could not load feedback.' }, { status })
  }
}

export async function POST(request: Request) {
  try {
    const { session, userId } = await getMemoryAccount()
    const body = await request.json().catch(() => null) as { conversationId?: unknown; messageId?: unknown; rating?: unknown } | null
    if (!body || typeof body.conversationId !== 'string' || typeof body.messageId !== 'string' || !['up', 'down'].includes(String(body.rating))) {
      return NextResponse.json({ error: 'Invalid feedback.' }, { status: 400 })
    }
    const conversation = await getConversation(session, userId, body.conversationId)
    const message = conversation.messages.find((item) => item.id === body.messageId && item.role === 'assistant')
    if (!message) return NextResponse.json({ error: 'Message not found.' }, { status: 404 })

    const params = new URLSearchParams()
    params.append('queries[]', JSON.stringify({ method: 'equal', attribute: 'owner_id', values: [userId] }))
    params.append('queries[]', JSON.stringify({ method: 'equal', attribute: 'message_id', values: [body.messageId] }))
    params.append('queries[]', JSON.stringify({ method: 'limit', values: [1] }))
    const existing = await appwriteRequest<Rows<FeedbackRow>>(
      `/tablesdb/${DATABASE}/tables/${TABLE}/rows?${params.toString()}`, { session },
    )
    const now = new Date().toISOString()
    const row = existing.rows?.[0]
    if (row) {
      await appwriteRequest(`/tablesdb/${DATABASE}/tables/${TABLE}/rows/${encodeURIComponent(row.$id)}`, {
        method: 'PATCH', session, body: { data: { rating: body.rating, updated_at: now } },
      })
    } else {
      await appwriteRequest(`/tablesdb/${DATABASE}/tables/${TABLE}/rows`, {
        method: 'POST', session,
        body: {
          rowId: crypto.randomUUID(),
          data: { owner_id: userId, message_id: body.messageId, conversation_id: body.conversationId, rating: body.rating, created_at: now, updated_at: now },
          permissions: ownerPermissions(userId),
        },
      })
    }
    return NextResponse.json({ saved: true, rating: body.rating })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : 'Could not save feedback. Please try again.' }, { status })
  }
}
