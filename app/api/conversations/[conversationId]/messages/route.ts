import { NextResponse } from 'next/server'
import {
  getCurrentAccount,
  getOwnedConversation,
  listConversationMessages,
} from '@/lib/server/conversation-store'

export const runtime = 'nodejs'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  try {
    const [{ session, account }, { conversationId }] = await Promise.all([
      getCurrentAccount(),
      params,
    ])
    await getOwnedConversation(session, account.$id, conversationId)
    const messages = await listConversationMessages(session, account.$id, conversationId)
    return NextResponse.json({ messages })
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    const status = code === 'AUTH_REQUIRED' ? 401 : code === 'CONVERSATION_NOT_FOUND' ? 404 : 503
    return NextResponse.json(
      { error: status === 401 ? 'Authentication required.' : status === 404 ? 'Conversation not found.' : 'Conversation messages are unavailable.' },
      { status },
    )
  }
}
