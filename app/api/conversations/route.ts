import { NextResponse } from 'next/server'
import { getCurrentAccount, listUserConversations, createUserConversation } from '@/lib/server/conversation-store'
import { DEFAULT_MODEL_ID, MODEL_IDS } from '@/lib/models'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const { session, account } = await getCurrentAccount()
    const conversations = await listUserConversations(session, account.$id)
    return NextResponse.json({ conversations })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json(
      { error: status === 401 ? 'Authentication required.' : 'Conversation storage is unavailable.' },
      { status },
    )
  }
}

export async function POST(request: Request) {
  try {
    const { session, account } = await getCurrentAccount()
    const body = await request.json().catch(() => null) as { title?: unknown; modelId?: unknown } | null
    if (!body || (body.title !== undefined && typeof body.title !== 'string')) {
      return NextResponse.json({ error: 'Invalid conversation details.' }, { status: 400 })
    }
    const title = (body.title || 'New conversation').trim().slice(0, 240) || 'New conversation'
    const modelId = typeof body.modelId === 'string' && MODEL_IDS.includes(body.modelId)
      ? body.modelId
      : DEFAULT_MODEL_ID
    const id = await createUserConversation(session, account.$id, title, modelId)
    return NextResponse.json({ id }, { status: 201 })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json(
      { error: status === 401 ? 'Authentication required.' : 'Conversation storage is not ready. Check Appwrite table create permissions.' },
      { status },
    )
  }
}
