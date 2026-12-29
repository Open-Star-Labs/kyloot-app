import { NextResponse } from 'next/server'
import { editConversationMessage } from '@/lib/server/conversation-store'
import { getMemoryAccount } from '@/lib/server/memory-store'

export const runtime = 'nodejs'

type Context = { params: Promise<{ id: string; messageId: string }> }

export async function PATCH(request: Request, context: Context) {
  try {
    const { session, userId } = await getMemoryAccount()
    const { id, messageId } = await context.params
    const body = await request.json().catch(() => null) as { content?: unknown } | null
    if (!body || typeof body.content !== 'string' || !body.content.trim() || body.content.length > 12000) {
      return NextResponse.json({ error: 'Enter a message between 1 and 12,000 characters.' }, { status: 400 })
    }
    await editConversationMessage(session, userId, id, messageId, body.content.trim())
    return NextResponse.json({ updated: true })
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    const status = code === 'AUTH_REQUIRED' ? 401 : code === 'CONVERSATION_NOT_FOUND' || code === 'MESSAGE_NOT_FOUND' ? 404 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : status === 404 ? 'Message not found.' : 'Could not edit this message.' }, { status })
  }
}
