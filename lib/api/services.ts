import { apiFetch, isApiConfigured } from './client'
import { mockAccount } from './mock-data'
import type { Account, ApiKey, Conversation, DailyUsage, Invoice, ModelUsage } from './types'

// Until the live API is configured, return empty collections instead of presenting
// generated sample records as real account activity.
async function withFallback<T>(path: string, fallback: T): Promise<T> {
  if (!isApiConfigured) return fallback
  return apiFetch<T>(path)
}

export const getDailyUsage = () => withFallback<DailyUsage[]>('/v1/usage/daily', [])
export const getModelUsage = () => withFallback<ModelUsage[]>('/v1/usage/models', [])
export const getApiKeys = () => withFallback<ApiKey[]>('/v1/keys', [])
export const getConversations = () => withFallback<Conversation[]>('/v1/conversations', [])
export const getInvoices = () => withFallback<Invoice[]>('/v1/billing/invoices', [])
export const getAccount = () => withFallback<Account>('/v1/account', mockAccount)

export { isApiConfigured }
