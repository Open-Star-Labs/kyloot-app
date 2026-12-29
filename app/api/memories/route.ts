import { NextResponse } from 'next/server'
import { createMemory, getMemoryAccount, listMemories } from '@/lib/server/memory-store'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const { session, userId } = await getMemoryAccount()
    return NextResponse.json({ memories: await listMemories(session, userId) })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : 'Memory storage is unavailable.' }, { status })
  }
}

export async function POST(request: Request) {
  try {
    const { session, userId } = await getMemoryAccount()
    const body = await request.json().catch(() => null) as { content?: unknown } | null
    if (!body || typeof body.content !== 'string') return NextResponse.json({ error: 'Enter a memory first.' }, { status: 400 })
    const content = body.content.trim()
    if (!content || content.length > 2000) return NextResponse.json({ error: 'Memory must be between 1 and 2,000 characters.' }, { status: 400 })
    const id = await createMemory(session, userId, content)
    return NextResponse.json({ id }, { status: 201 })
  } catch (error) {
    const status = error instanceof Error && error.message === 'AUTH_REQUIRED' ? 401 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : 'Memory could not be saved.' }, { status })
  }
}

export async function DELETE(request: Request) {
  try {
    const { session, userId } = await getMemoryAccount()
    const body = await request.json().catch(() => null) as { id?: unknown } | null
    if (!body || typeof body.id !== 'string' || !/^[A-Za-z0-9._-]{1,36}$/.test(body.id)) {
      return NextResponse.json({ error: 'Invalid memory ID.' }, { status: 400 })
    }
    const { deleteMemory } = await import('@/lib/server/memory-store')
    await deleteMemory(session, userId, body.id)
    return NextResponse.json({ deleted: true })
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    const status = code === 'AUTH_REQUIRED' ? 401 : code === 'MEMORY_NOT_FOUND' ? 404 : 503
    return NextResponse.json({ error: status === 401 ? 'Authentication required.' : status === 404 ? 'Memory not found.' : 'Memory could not be deleted.' }, { status })
  }
}
