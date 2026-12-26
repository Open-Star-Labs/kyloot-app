import { appwriteConfig } from './appwrite'

export const USER_FILES_BUCKET = 'user-files'
export const MAX_USER_FILE_BYTES = 20 * 1024 * 1024

const ALLOWED_TYPES: Record<string, string[]> = {
  pdf: ['application/pdf'],
  txt: ['text/plain'],
  md: ['text/markdown', 'text/plain'],
  csv: ['text/csv', 'application/vnd.ms-excel', 'text/plain'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
}

export function sanitizeFileName(value: string) {
  const cleaned = value
    .normalize('NFC')
    .replace(/[\\/\\\\]/g, '-')
    .replace(/[^\\p{L}\\p{N}._ -]/gu, '')
    .replace(/\\s+/g, ' ')
    .trim()
    .replace(/^\\.+/, '')
    .slice(0, 120)

  return cleaned || 'upload'
}

export function validateUserFile(file: File) {
  if (file.size < 1) return 'Empty files are not allowed.'
  if (file.size > MAX_USER_FILE_BYTES) return 'The maximum file size is 20 MB.'

  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  const allowedMimeTypes = ALLOWED_TYPES[extension]
  if (!allowedMimeTypes) return 'This file type is not supported.'

  const mimeType = file.type.toLowerCase()
  if (mimeType && !allowedMimeTypes.includes(mimeType)) {
    return 'The file type does not match its extension.'
  }

  return null
}

export function userFilePermissions(userId: string) {
  const role = `user:${userId}`
  return [
    `read("${role}")`,
    `update("${role}")`,
    `delete("${role}")`,
  ]
}

export function appwriteStorageUrl(path: string) {
  const { endpoint, projectId } = appwriteConfig()
  return { url: `${endpoint}/storage/buckets/${USER_FILES_BUCKET}/files${path}`, projectId }
}

export function isSameOriginRequest(request: Request) {
  const origin = request.headers.get('origin')
  const fetchSite = request.headers.get('sec-fetch-site')
  return (!origin || origin === new URL(request.url).origin) && fetchSite !== 'cross-site'
}

export function isValidFileId(value: string) {
  return /^[A-Za-z0-9._-]{1,36}$/.test(value)
}
