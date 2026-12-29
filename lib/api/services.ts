import { apiFetch, isApiConfigured } from './client'
import type { Account, ApiKey, Conversation, DailyUsage, Invoice, ModelUsage } from './types'

// Services read from the real API when NEXT_PUBLIC_API_BASE_URL is set.
// When not configured, return empty data so the UI shows proper empty states instead of sample figures.
async function withFallback<T>(path: string, fallback: T): Promise<T> {
  if (!isApiConfigured) return fallback
  return apiFetch<T>(path)
}

const emptyAccount: Account = {
  plan: 'Starter',
  monthlyTokenLimit: 0,
  cardBrand: '',
  cardLast4: '',
  cardExpiry: '',
  renewsOn: '',
}

export const getDailyUsage = () => withFallback<DailyUsage[]>('/v1/usage/daily', [])
export const getModelUsage = () => withFallback<ModelUsage[]>('/v1/usage/models', [])
export const getApiKeys = () => withFallback<ApiKey[]>('/v1/keys', [])
export const getConversations = () => withFallback<Conversation[]>('/v1/conversations', [])
export const getInvoices = () => withFallback<Invoice[]>('/v1/billing/invoices', [])
export const getAccount = () => withFallback<Account>('/v1/account', emptyAccount)

export { isApiConfigured }
