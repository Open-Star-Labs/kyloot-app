import { NextResponse } from 'next/server'
import { getMemoryAccount } from '@/lib/server/memory-store'
import { deleteConversation, getConversation } from '@/lib/server/conversation-store'

export const runtime = 'nodejs'

type Context = { params: Promise<{ id: string }> }

export async function GET(_request: Request, context: Context) {
  try {
    const { session, userId } = await getMemoryAccount()
    const { id } = await context.params
    const conversation = await getConversation(session, userId, id)
    return NextResponse.json({ conversation })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : error instanceof Error && error.message === 'CONVERSATION_NOT_FOUND' ? 404 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : status === 404 ? 'Conversation not found.' : 'Could not load conversation.' }, { status })
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const { session, userId } = await getMemoryAccount()
    const { id } = await context.params
    await deleteConversation(session, userId, id)
    return NextResponse.json({ deleted: true })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : error instanceof Error && error.message === 'CONVERSATION_NOT_FOUND' ? 404 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : status === 404 ? 'Conversation not found.' : 'Could not delete conversation.' }, { status })
  }
}
