import { NextResponse } from 'next/server'
import { getCurrentAccount } from '@/lib/server/conversation-store'
import {
  appwriteStorageUrl,
  isSameOriginRequest,
  MAX_USER_FILE_BYTES,
  sanitizeFileName,
  userFilePermissions,
  validateUserFile,
} from '@/lib/server/user-files'

export const runtime = 'nodejs'

const MAX_MULTIPART_BYTES = MAX_USER_FILE_BYTES + 128 * 1024

async function readLimitedUploadBody(request: Request): Promise<Blob | null> {
  const contentLength = request.headers.get('content-length')
  if (contentLength && Number.isFinite(Number(contentLength)) && Number(contentLength) > MAX_MULTIPART_BYTES) {
    return null
  }

  const reader = request.body?.getReader()
  if (!reader) return new Blob([])

  const chunks: Uint8Array[] = []
  let totalBytes = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue

      totalBytes += value.byteLength
      if (totalBytes > MAX_MULTIPART_BYTES) {
        await reader.cancel().catch(() => undefined)
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  return new Blob(chunks)
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-origin requests are not allowed.' }, { status: 403 })
  }

  let session: string
  let account: { $id: string }
  try {
    const current = await getCurrentAccount()
    session = current.session
    account = current.account
  } catch {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  const uploadBody = await readLimitedUploadBody(request)
  if (!uploadBody) {
    return NextResponse.json({ error: 'The upload request is too large.' }, { status: 413 })
  }

  let form: FormData
  try {
    const boundedRequest = new Request(request.url, {
      method: 'POST',
      headers: request.headers,
      body: uploadBody,
    })
    form = await boundedRequest.formData()
  } catch {
    return NextResponse.json({ error: 'A valid multipart file upload is required.' }, { status: 400 })
  }

  const file = form.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Choose a file to upload.' }, { status: 400 })
  }

  if (file.size > MAX_USER_FILE_BYTES) {
    return NextResponse.json({ error: 'The maximum file size is 4 MB.' }, { status: 413 })
  }

  const validationError = validateUserFile(file)
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 415 })
  }

  try {
    const { url, projectId } = appwriteStorageUrl('')
    const upstreamForm = new FormData()
    upstreamForm.append('fileId', 'unique()')
    upstreamForm.append(
      'file',
      new Blob([await file.arrayBuffer()], { type: file.type || 'application/octet-stream' }),
      sanitizeFileName(file.name),
    )
    for (const permission of userFilePermissions(account.$id)) {
      upstreamForm.append('permissions[]', permission)
    }

    const upstream = await fetch(url, {
      method: 'POST',
      headers: {
        'X-Appwrite-Project': projectId,
        'X-Appwrite-Session': session,
      },
      body: upstreamForm,
      cache: 'no-store',
    })

    const payload = await upstream.json().catch(() => null) as {
      $id?: string
      name?: string
      mimeType?: string
      sizeOriginal?: number
      $createdAt?: string
    } | null

    if (!upstream.ok || !payload?.$id) {
      console.error('[KYLOOT] User file upload failed', { status: upstream.status })
      return NextResponse.json(
        { error: upstream.status === 413 ? 'The file exceeds the storage limit.' : 'The file could not be uploaded.' },
        { status: upstream.status === 413 ? 413 : 502 },
      )
    }

    return NextResponse.json({
      file: {
        id: payload.$id,
        name: payload.name ?? sanitizeFileName(file.name),
        mimeType: payload.mimeType ?? file.type,
        size: payload.sizeOriginal ?? file.size,
        createdAt: payload.$createdAt ?? new Date().toISOString(),
      },
    }, { status: 201 })
  } catch (error) {
    console.error('[KYLOOT] User file storage unavailable', {
      type: error instanceof Error ? error.name : 'unknown_error',
    })
    return NextResponse.json({ error: 'File storage is temporarily unavailable.' }, { status: 503 })
  }
}
