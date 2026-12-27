import { NextResponse } from 'next/server'
import { deleteOwnedConversation, getCurrentAccount } from '@/lib/server/conversation-store'

export const runtime = 'nodejs'

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  try {
    const [{ session, account }, { conversationId }] = await Promise.all([
      getCurrentAccount(),
      params,
    ])
    await deleteOwnedConversation(session, account.$id, conversationId)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    const status = code === 'AUTH_REQUIRED' ? 401 : code === 'CONVERSATION_NOT_FOUND' ? 404 : 503
    return NextResponse.json(
      { error: status === 401 ? 'Authentication required.' : status === 404 ? 'Conversation not found.' : 'Conversation could not be deleted.' },
      { status },
    )
  }
}
