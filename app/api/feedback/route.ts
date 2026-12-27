import { NextResponse } from 'next/server'
import { AppwriteError, appwriteRequest } from '@/lib/server/appwrite'
import { getCurrentAccount, getOwnedConversation } from '@/lib/server/conversation-store'
import { isSameOriginRequest } from '@/lib/server/user-files'

export const runtime = 'nodejs'

const DATABASE_ID = 'kyloot_core'
const TABLE_ID = 'message_feedback'

type FeedbackRow = {
  $id: string
  owner_id: string
  message_id: string
  conversation_id: string
  rating: 'up' | 'down'
  created_at: string
  updated_at: string
}

type RowsResponse = { rows?: FeedbackRow[] }

function listPath(ownerId: string, conversationId: string) {
  const params = new URLSearchParams()
  params.append('queries[]', JSON.stringify({ method: 'equal', attribute: 'owner_id', values: [ownerId] }))
  params.append('queries[]', JSON.stringify({ method: 'equal', attribute: 'conversation_id', values: [conversationId] }))
  params.append('queries[]', JSON.stringify({ method: 'limit', values: [200] }))
  return `/tablesdb/${DATABASE_ID}/tables/${TABLE_ID}/rows?${params.toString()}`
}

function ownerPermissions(userId: string) {
  const role = `user:${userId}`
  return [`read("${role}")`, `update("${role}")`, `delete("${role}")`]
}

export async function GET(request: Request) {
  try {
    const { session, account } = await getCurrentAccount()
    const conversationId = new URL(request.url).searchParams.get('conversationId') || ''
    if (!/^[A-Za-z0-9._-]{1,36}$/.test(conversationId)) {
      return NextResponse.json({ error: 'A valid conversation is required.' }, { status: 400 })
    }
    await getOwnedConversation(session, account.$id, conversationId)
    const result = await appwriteRequest<RowsResponse>(listPath(account.$id, conversationId), { session })
    const feedback = Object.fromEntries(
      (result.rows ?? []).map((row) => [row.message_id, row.rating]),
    ) as Record<string, 'up' | 'down'>
    return NextResponse.json({ feedback }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    const status = error instanceof AppwriteError ? error.status : 0
    const code = error instanceof Error ? error.message : ''
    return NextResponse.json(
      { error: code === 'AUTH_REQUIRED' ? 'Authentication required.' : status === 404 ? 'Conversation not found.' : 'Feedback could not be loaded.' },
      { status: code === 'AUTH_REQUIRED' ? 401 : status === 404 ? 404 : 503 },
    )
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin requests are not allowed.' }, { status: 403 })
  }

  try {
    const { session, account } = await getCurrentAccount()
    const body = await request.json().catch(() => null) as {
      messageId?: unknown
      conversationId?: unknown
      rating?: unknown
    } | null

    if (
      !body ||
      typeof body.messageId !== 'string' ||
      !/^[A-Za-z0-9._-]{1,36}$/.test(body.messageId) ||
      typeof body.conversationId !== 'string' ||
      !/^[A-Za-z0-9._-]{1,36}$/.test(body.conversationId) ||
      (body.rating !== 'up' && body.rating !== 'down')
    ) {
      return NextResponse.json({ error: 'Invalid feedback details.' }, { status: 400 })
    }

    await getOwnedConversation(session, account.$id, body.conversationId)

    const message = await appwriteRequest<{
      $id: string
      owner_id: string
      conversation_id: string
      role: string
    }>(
      `/tablesdb/${DATABASE_ID}/tables/messages/rows/${encodeURIComponent(body.messageId)}`,
      { session },
    )

    if (
      message.$id !== body.messageId ||
      message.owner_id !== account.$id ||
      message.conversation_id !== body.conversationId ||
      message.role !== 'assistant'
    ) {
      return NextResponse.json({ error: 'Assistant message not found.' }, { status: 404 })
    }

    const now = new Date().toISOString()
    const rowPath = `/tablesdb/${DATABASE_ID}/tables/${TABLE_ID}/rows/${encodeURIComponent(body.messageId)}`
    let existing: FeedbackRow | null = null
    try {
      existing = await appwriteRequest<FeedbackRow>(rowPath, { session })
    } catch (error) {
      if (!(error instanceof AppwriteError) || error.status !== 404) throw error
    }

    if (existing) {
      if (existing.owner_id !== account.$id || existing.message_id !== body.messageId) {
        return NextResponse.json({ error: 'Feedback could not be updated.' }, { status: 409 })
      }
      await appwriteRequest(rowPath, {
        method: 'PATCH',
        session,
        body: { data: { rating: body.rating, updated_at: now } },
      })
    } else {
      await appwriteRequest(
        `/tablesdb/${DATABASE_ID}/tables/${TABLE_ID}/rows`,
        {
          method: 'POST',
          session,
          body: {
            rowId: body.messageId,
            data: {
              owner_id: account.$id,
              message_id: body.messageId,
              conversation_id: body.conversationId,
              rating: body.rating,
              created_at: now,
              updated_at: now,
            },
            permissions: ownerPermissions(account.$id),
          },
        },
      )
    }

    return NextResponse.json({ saved: true, messageId: body.messageId, rating: body.rating })
  } catch (error) {
    const status = error instanceof AppwriteError ? error.status : 0
    const code = error instanceof Error ? error.message : ''
    return NextResponse.json(
      { error: code === 'AUTH_REQUIRED' ? 'Authentication required.' : status === 404 ? 'Message or conversation not found.' : 'Feedback could not be saved. Please try again.' },
      { status: code === 'AUTH_REQUIRED' ? 401 : status === 404 ? 404 : 503 },
    )
  }
}
