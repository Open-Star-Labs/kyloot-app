import { createHash } from 'node:crypto'

const WINDOW_SECONDS = 60
const RATE_LIMIT_SCRIPT = [
  "local count = redis.call('INCR', KEYS[1])",
  "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end",
  "return count",
].join('\n')

export async function checkChatRateLimit(accountId: string) {
  const rawUrl = process.env.UPSTASH_REDIS_REST_URL?.trim()
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim()

  // Local development may run without Redis. Deployed environments fail closed.
  if (!rawUrl && !token && process.env.NODE_ENV !== 'production') {
    return { allowed: true, retryAfter: 0 }
  }
  if (!rawUrl || !token) {
    throw new Error('CHAT_RATE_LIMIT_NOT_CONFIGURED')
  }

  const configuredLimit = Number(process.env.CHAT_RATE_LIMIT_PER_MINUTE ?? '12')
  if (!Number.isInteger(configuredLimit) || configuredLimit < 1 || configuredLimit > 120) {
    throw new Error('CHAT_RATE_LIMIT_CONFIG_INVALID')
  }

  const endpoint = new URL(rawUrl)
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) {
    throw new Error('CHAT_RATE_LIMIT_URL_INVALID')
  }

  const nowSeconds = Math.floor(Date.now() / 1000)
  const windowId = Math.floor(nowSeconds / WINDOW_SECONDS)
  const retryAfter = WINDOW_SECONDS - (nowSeconds % WINDOW_SECONDS)
  const accountHash = createHash('sha256').update(accountId).digest('hex')
  const key = `kyloot:chat:v1:${accountHash}:${windowId}`

  const response = await fetch(endpoint.toString().replace(/\/+$/, ''), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['EVAL', RATE_LIMIT_SCRIPT, '1', key, String(WINDOW_SECONDS + 5)]),
    cache: 'no-store',
  })

  const payload = await response.json().catch(() => null) as { result?: unknown; error?: string } | null
  const count = Number(payload?.result)
  if (!response.ok || !payload || payload.error || !Number.isSafeInteger(count) || count < 1) {
    throw new Error('CHAT_RATE_LIMIT_PROVIDER_ERROR')
  }

  return {
    allowed: count <= configuredLimit,
    retryAfter: count <= configuredLimit ? 0 : retryAfter,
  }
}
