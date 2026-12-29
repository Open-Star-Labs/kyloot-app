import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { appwriteRequest } from './appwrite'

export type ProviderId = 'google' | 'groq' | 'openrouter' | 'cloudflare'
type ProviderRow = {
  $id: string
  owner_id: string
  provider_id: ProviderId
  api_key_ciphertext: string
  masked_key: string
  status: 'active' | 'disabled'
  status_reason?: string
  account_id?: string
  created_at: string
  updated_at: string
}
type RowsResponse = { rows?: ProviderRow[] }

const DATABASE = 'kyloot_core'
const TABLE = 'provider_connections'

function adminKey() {
  const key = process.env.APPWRITE_API_KEY?.trim()
  if (!key) throw new Error('APPWRITE_ADMIN_KEY_MISSING')
  return key
}

function encryptionKey() {
  // APPWRITE_API_KEY is a server-only high-entropy secret. Rotating it requires
  // re-encrypting existing provider credentials before removing the old key.
  return createHash('sha256').update('KYLOOT:BYOK:v1:').update(adminKey()).digest()
}

function encryptApiKey(value: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.')
}

function decryptApiKey(value: string) {
  const [version, ivText, tagText, encryptedText] = value.split('.')
  if (version !== 'v1' || !ivText || !tagText || !encryptedText) throw new Error('PROVIDER_KEY_CIPHERTEXT_INVALID')
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivText, 'base64url'))
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'))
  return Buffer.concat([decipher.update(Buffer.from(encryptedText, 'base64url')), decipher.final()]).toString('utf8')
}

function query(method: string, attribute?: string, values?: unknown[]) {
  return JSON.stringify({ method, ...(attribute ? { attribute } : {}), ...(values ? { values } : {}) })
}

async function listRows(ownerId: string) {
  const params = new URLSearchParams()
  params.append('queries[]', query('equal', 'owner_id', [ownerId]))
  params.append('queries[]', query('limit', undefined, [20]))
  const result = await appwriteRequest<RowsResponse>(
    `/tablesdb/${DATABASE}/tables/${TABLE}/rows?${params.toString()}`,
    { apiKey: adminKey() },
  )
  return result.rows ?? []
}

function permissions(ownerId: string) {
  const role = `user:${ownerId}`
  return [`read("${role}")`, `update("${role}")`, `delete("${role}")`]
}

export async function listProviderConnections(ownerId: string) {
  return (await listRows(ownerId)).map((row) => ({
    providerId: row.provider_id,
    maskedKey: row.masked_key,
    status: row.status,
    statusReason: row.status_reason ?? null,
    accountId: row.account_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))
}

export async function getProviderConnection(ownerId: string, providerId: ProviderId) {
  const row = (await listRows(ownerId)).find((item) => item.provider_id === providerId)
  if (!row) return null
  return {
    id: row.$id,
    providerId: row.provider_id,
    apiKey: decryptApiKey(row.api_key_ciphertext),
    status: row.status,
    statusReason: row.status_reason ?? null,
    accountId: row.account_id ?? null,
  }
}

export async function saveProviderConnection(ownerId: string, providerId: ProviderId, apiKey: string, accountId?: string) {
  const rows = await listRows(ownerId)
  const existing = rows.find((row) => row.provider_id === providerId)
  const now = new Date().toISOString()
  const data = {
    owner_id: ownerId,
    provider_id: providerId,
    api_key_ciphertext: encryptApiKey(apiKey),
    masked_key: `••••••••${apiKey.slice(-4)}`,
    status: 'active',
    status_reason: '',
    ...(accountId ? { account_id: accountId } : {}),
    updated_at: now,
    ...(!existing ? { created_at: now } : {}),
  }
  if (existing) {
    await appwriteRequest(
      `/tablesdb/${DATABASE}/tables/${TABLE}/rows/${encodeURIComponent(existing.$id)}`,
      { method: 'PATCH', body: { data }, apiKey: adminKey() },
    )
  } else {
    await appwriteRequest(
      `/tablesdb/${DATABASE}/tables/${TABLE}/rows`,
      { method: 'POST', body: { rowId: crypto.randomUUID(), data, permissions: permissions(ownerId) }, apiKey: adminKey() },
    )
  }
}

export async function disableProviderConnection(ownerId: string, providerId: ProviderId, reason: string) {
  const existing = (await listRows(ownerId)).find((row) => row.provider_id === providerId)
  if (!existing) return
  await appwriteRequest(
    `/tablesdb/${DATABASE}/tables/${TABLE}/rows/${encodeURIComponent(existing.$id)}`,
    { method: 'PATCH', body: { data: { status: 'disabled', status_reason: reason, updated_at: new Date().toISOString() } }, apiKey: adminKey() },
  )
}

export async function deleteProviderConnection(ownerId: string, providerId: ProviderId) {
  const existing = (await listRows(ownerId)).find((row) => row.provider_id === providerId)
  if (!existing) return
  await appwriteRequest(
    `/tablesdb/${DATABASE}/tables/${TABLE}/rows/${encodeURIComponent(existing.$id)}`,
    { method: 'DELETE', apiKey: adminKey() },
  )
}
