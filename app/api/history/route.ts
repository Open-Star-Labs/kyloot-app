import { NextResponse } from 'next/server'
import { getMemoryAccount } from '@/lib/server/memory-store'
import { createConversation, listConversations } from '@/lib/server/conversation-store'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const { session, userId } = await getMemoryAccount()
    return NextResponse.json({ conversations: await listConversations(session, userId) })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : 'History is unavailable.' }, { status })
  }
}

export async function POST(request: Request) {
  try {
    const { session, userId } = await getMemoryAccount()
    const body = await request.json().catch(() => null) as { modelId?: unknown; title?: unknown } | null
    if (!body || typeof body.modelId !== 'string' || body.modelId.length > 120) {
      return NextResponse.json({ error: 'Choose a valid model.' }, { status: 400 })
    }
    const id = await createConversation(session, userId, body.modelId, typeof body.title === 'string' ? body.title : 'New conversation')
    return NextResponse.json({ id }, { status: 201 })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : 'Could not create conversation.' }, { status })
  }
}
