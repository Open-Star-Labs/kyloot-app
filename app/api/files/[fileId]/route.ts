import { NextResponse } from 'next/server'
import { getCurrentAccount } from '@/lib/server/conversation-store'
import {
  appwriteStorageUrl,
  isSameOriginRequest,
  isValidFileId,
  sanitizeFileName,
} from '@/lib/server/user-files'

export const runtime = 'nodejs'

type FileMetadata = {
  $id: string
  name: string
  mimeType?: string
  sizeOriginal?: number
}

async function getFileContext(fileId: string) {
  const { session } = await getCurrentAccount()
  const { url, projectId } = appwriteStorageUrl(`/${encodeURIComponent(fileId)}`)
  const response = await fetch(url, {
    headers: {
      'X-Appwrite-Project': projectId,
      'X-Appwrite-Session': session,
    },
    cache: 'no-store',
  })

  if (!response.ok) throw new Error('FILE_NOT_FOUND')
  const metadata = await response.json() as FileMetadata
  if (metadata.$id !== fileId) throw new Error('FILE_NOT_FOUND')
  return { session, url, projectId, metadata }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin requests are not allowed.' }, { status: 403 })
  }

  const { fileId } = await params
  if (!isValidFileId(fileId)) {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 })
  }

  try {
    const { session, url, projectId, metadata } = await getFileContext(fileId)
    const upstream = await fetch(`${url}/download`, {
      headers: {
        'X-Appwrite-Project': projectId,
        'X-Appwrite-Session': session,
      },
      cache: 'no-store',
    })

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: 'File not found.' }, { status: 404 })
    }

    const safeName = sanitizeFileName(metadata.name)
    const wantsInline = new URL(request.url).searchParams.get('inline') === '1'
    const isSafeInlineImage = ['image/png', 'image/jpeg', 'image/webp'].includes((metadata.mimeType || '').toLowerCase())
    const headers = new Headers({
      'Content-Type': metadata.mimeType || 'application/octet-stream',
      'Content-Disposition': `${wantsInline && isSafeInlineImage ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    })
    if (metadata.sizeOriginal !== undefined) {
      headers.set('Content-Length', String(metadata.sizeOriginal))
    }

    return new Response(upstream.body, { status: 200, headers })
  } catch {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin requests are not allowed.' }, { status: 403 })
  }

  const { fileId } = await params
  if (!isValidFileId(fileId)) {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 })
  }

  try {
    const { session, url, projectId } = await getFileContext(fileId)
    const upstream = await fetch(url, {
      method: 'DELETE',
      headers: {
        'X-Appwrite-Project': projectId,
        'X-Appwrite-Session': session,
      },
      cache: 'no-store',
    })

    if (!upstream.ok) {
      return NextResponse.json({ error: 'File could not be deleted.' }, { status: 502 })
    }

    return new NextResponse(null, { status: 204 })
  } catch {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 })
  }
}
