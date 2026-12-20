import { apiFetch, isApiConfigured } from './client'
import {
  mockAccount,
  mockApiKeys,
  mockConversations,
  mockDailyUsage,
  mockInvoices,
  mockModelUsage,
} from './mock-data'
import type { Account, ApiKey, Conversation, DailyUsage, Invoice, ModelUsage } from './types'

// Each service reads from the real API once NEXT_PUBLIC_API_BASE_URL is set,
// and falls back to demo data until then so every screen stays explorable.
async function withFallback<T>(path: string, fallback: T): Promise<T> {
  if (!isApiConfigured) return fallback
  return apiFetch<T>(path)
}

export const getDailyUsage = () => withFallback<DailyUsage[]>('/v1/usage/daily', mockDailyUsage)
export const getModelUsage = () => withFallback<ModelUsage[]>('/v1/usage/models', mockModelUsage)
export const getApiKeys = () => withFallback<ApiKey[]>('/v1/keys', mockApiKeys)
export const getConversations = () => withFallback<Conversation[]>('/v1/conversations', mockConversations)
export const getInvoices = () => withFallback<Invoice[]>('/v1/billing/invoices', mockInvoices)
export const getAccount = () => withFallback<Account>('/v1/account', mockAccount)

export { isApiConfigured }
