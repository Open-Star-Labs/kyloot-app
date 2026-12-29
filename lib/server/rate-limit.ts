import { createHash } from 'node:crypto'

const MINUTE_SECONDS = 60
const DAY_SECONDS = 24 * 60 * 60
const SCRIPT = [
  "local minuteCount = redis.call('INCR', KEYS[1])",
  "if minuteCount == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end",
  "local dayCount = redis.call('INCR', KEYS[2])",
  "if dayCount == 1 then redis.call('EXPIRE', KEYS[2], ARGV[2]) end",
  "return {minuteCount, dayCount}",
].join('\n')

type RedisReply = { result?: unknown; error?: string }

async function redisCommand<T>(command: unknown[]) {
  const rawUrl = process.env.UPSTASH_REDIS_REST_URL?.trim()
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  if (!rawUrl || !token) throw new Error('QUOTA_STORE_NOT_CONFIGURED')
  const endpoint = new URL(rawUrl)
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) throw new Error('QUOTA_STORE_URL_INVALID')
  const response = await fetch(endpoint.toString().replace(/\/+$/, ''), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
    cache: 'no-store',
  })
  const payload = await response.json().catch(() => null) as RedisReply | null
  if (!response.ok || !payload || payload.error) throw new Error('QUOTA_STORE_UNAVAILABLE')
  return payload.result as T
}

function keysFor(accountId: string) {
  const hash = createHash('sha256').update(accountId).digest('hex')
  const now = Math.floor(Date.now() / 1000)
  return {
    minute: `kyloot:quota:v1:${hash}:m:${Math.floor(now / MINUTE_SECONDS)}`,
    day: `kyloot:quota:v1:${hash}:d:${Math.floor(now / DAY_SECONDS)}`,
    minuteRetry: MINUTE_SECONDS - (now % MINUTE_SECONDS),
    dayRetry: DAY_SECONDS - (now % DAY_SECONDS),
  }
}

function limits() {
  const perMinute = Number(process.env.CHAT_RATE_LIMIT_PER_MINUTE ?? '12')
  const perDay = Number(process.env.CHAT_DAILY_LIMIT ?? '40')
  if (!Number.isInteger(perMinute) || perMinute < 1 || perMinute > 120 ||
      !Number.isInteger(perDay) || perDay < 1 || perDay > 1000) {
    throw new Error('QUOTA_CONFIG_INVALID')
  }
  return { perMinute, perDay }
}

export async function consumeChatQuota(accountId: string, personalProviderKey = false) {
  const { perMinute, perDay } = limits()
  const keys = keysFor(accountId)
  const result = await redisCommand<number[]>([
    'EVAL', SCRIPT, '2', keys.minute, keys.day,
    String(MINUTE_SECONDS + 5), String(DAY_SECONDS + 60),
  ])
  const minuteUsed = Number(result?.[0])
  const dayUsed = Number(result?.[1])
  if (!Number.isSafeInteger(minuteUsed) || !Number.isSafeInteger(dayUsed)) {
    throw new Error('QUOTA_STORE_BAD_RESPONSE')
  }
  const allowed = minuteUsed <= perMinute && (personalProviderKey || dayUsed <= perDay)
  return {
    allowed,
    minuteUsed,
    dayUsed,
    perMinute,
    perDay,
    retryAfter: !personalProviderKey && dayUsed > perDay ? keys.dayRetry : minuteUsed > perMinute ? keys.minuteRetry : 0,
    resetsAt: new Date(Date.now() + (!personalProviderKey && dayUsed > perDay ? keys.dayRetry : keys.minuteRetry) * 1000).toISOString(),
  }
}

export async function readChatQuota(accountId: string) {
  const { perMinute, perDay } = limits()
  const keys = keysFor(accountId)
  const [minuteRaw, dayRaw] = await redisCommand<Array<number | null>>([
    'MGET', keys.minute, keys.day,
  ])
  const minuteUsed = Number(minuteRaw ?? 0)
  const dayUsed = Number(dayRaw ?? 0)
  return {
    minuteUsed,
    dayUsed,
    perMinute,
    perDay,
    minuteResetsAt: new Date(Date.now() + keys.minuteRetry * 1000).toISOString(),
    dayResetsAt: new Date(Date.now() + keys.dayRetry * 1000).toISOString(),
  }
}
