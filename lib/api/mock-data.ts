import { MODELS } from '@/lib/models'
import type { Account, ApiKey, Conversation, DailyUsage, Invoice, ModelUsage } from './types'

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

const rand = seeded(42)
const END = new Date('2026-12-19T00:00:00Z')

export const mockDailyUsage: DailyUsage[] = Array.from({ length: 90 }, (_, i) => {
  const d = new Date(END)
  d.setUTCDate(d.getUTCDate() - (89 - i))
  const trend = 1800 + i * 38
  const weekday = d.getUTCDay()
  const weekendDip = weekday === 0 || weekday === 6 ? 0.68 : 1
  const requests = Math.round((trend + rand() * 900) * weekendDip)
  const tokens = Math.round(requests * (820 + rand() * 260))
  return {
    date: d.toISOString().slice(0, 10),
    requests,
    tokens,
    cost: Number(((tokens / 1_000_000) * 4.2).toFixed(2)),
    latency: Math.round(310 + rand() * 160),
  }
})

const shares = [0.34, 0.24, 0.2, 0.1, 0.08, 0.04]
const last30 = mockDailyUsage.slice(-30)
const totalRequests30 = last30.reduce((a, d) => a + d.requests, 0)
const totalTokens30 = last30.reduce((a, d) => a + d.tokens, 0)

export const mockModelUsage: ModelUsage[] = MODELS.map((m, i) => {
  const tokens = Math.round(totalTokens30 * shares[i])
  return {
    modelId: m.id,
    requests: Math.round(totalRequests30 * shares[i]),
    tokens,
    cost: Number((((tokens * 0.6) / 1_000_000) * m.inputPrice + ((tokens * 0.4) / 1_000_000) * m.outputPrice).toFixed(2)),
  }
})

export const mockApiKeys: ApiKey[] = [
  {
    id: 'key_01',
    name: 'Production — web app',
    prefix: 'arc_live_7Hq2',
    createdAt: '2026-08-14',
    lastUsed: '2026-12-19',
    scope: 'Inference only',
  },
  {
    id: 'key_02',
    name: 'Staging',
    prefix: 'arc_test_K9xd',
    createdAt: '2026-10-02',
    lastUsed: '2026-12-17',
    scope: 'Full access',
  },
  {
    id: 'key_03',
    name: 'Analytics export',
    prefix: 'arc_live_2mPa',
    createdAt: '2026-11-21',
    lastUsed: null,
    scope: 'Read only',
  },
]

export const mockConversations: Conversation[] = [
  {
    id: 'c_01',
    title: 'Quarterly board memo draft',
    preview: 'Tighten the second section and make the revenue narrative more concrete…',
    modelId: 'anthropic/claude-sonnet-5.5',
    messages: 14,
    updatedAt: '2026-12-19T09:42:00Z',
  },
  {
    id: 'c_02',
    title: 'Refactor billing webhook handler',
    preview: 'Here is a version that makes the handler idempotent using the event ID…',
    modelId: 'openai/gpt-5.2',
    messages: 22,
    updatedAt: '2026-12-19T07:15:00Z',
  },
  {
    id: 'c_03',
    title: 'Customer interview synthesis',
    preview: 'Three themes stood out across the 18 interviews: onboarding friction…',
    modelId: 'google/gemini-3.5-flash',
    messages: 9,
    updatedAt: '2026-12-18T16:03:00Z',
  },
  {
    id: 'c_04',
    title: 'Traduction de la page tarifs',
    preview: 'Voici une traduction qui conserve le ton concis de la version anglaise…',
    modelId: 'mistral/mistral-large-4',
    messages: 6,
    updatedAt: '2026-12-18T11:27:00Z',
  },
  {
    id: 'c_05',
    title: 'Probability puzzle walkthrough',
    preview: 'Let’s condition on the first draw. If the first card is red, then…',
    modelId: 'deepseek/deepseek-v4-pro',
    messages: 11,
    updatedAt: '2026-12-16T20:48:00Z',
  },
  {
    id: 'c_06',
    title: 'Support ticket triage rules',
    preview: 'Categorized 240 tickets into 7 intents with a confidence threshold of…',
    modelId: 'anthropic/claude-haiku-5.5',
    messages: 4,
    updatedAt: '2026-12-15T13:10:00Z',
  },
  {
    id: 'c_07',
    title: 'Launch announcement — tone options',
    preview: 'Option B leads with the customer outcome instead of the feature list…',
    modelId: 'anthropic/claude-sonnet-5.5',
    messages: 8,
    updatedAt: '2026-12-11T10:05:00Z',
  },
  {
    id: 'c_08',
    title: 'SQL query for cohort retention',
    preview: 'This query buckets users by signup week and computes weekly retention…',
    modelId: 'openai/gpt-5.2',
    messages: 5,
    updatedAt: '2026-12-08T15:33:00Z',
  },
]

export const mockInvoices: Invoice[] = [
  { id: 'INV-2026-012', date: '2026-12-01', amount: 489.2, status: 'Pending' },
  { id: 'INV-2026-011', date: '2026-11-01', amount: 412.75, status: 'Paid' },
  { id: 'INV-2026-010', date: '2026-10-01', amount: 386.1, status: 'Paid' },
  { id: 'INV-2026-009', date: '2026-09-01', amount: 301.44, status: 'Paid' },
  { id: 'INV-2026-008', date: '2026-08-01', amount: 249, status: 'Paid' },
]

export const mockAccount: Account = {
  name: 'Lena Okafor',
  email: 'lena@northwind.studio',
  company: 'Northwind Studio',
  role: 'Engineering Lead',
  plan: 'Pro',
  monthlyTokenLimit: 150_000_000,
  cardBrand: 'Visa',
  cardLast4: '4242',
  cardExpiry: '08/28',
  renewsOn: '2027-01-01',
}
