export type DailyUsage = {
  date: string
  requests: number
  tokens: number
  cost: number
  latency: number
}

export type ModelUsage = {
  modelId: string
  requests: number
  tokens: number
  cost: number
}

export type ApiKey = {
  id: string
  name: string
  prefix: string
  createdAt: string
  lastUsed: string | null
  scope: 'Full access' | 'Read only' | 'Inference only'
}

export type Conversation = {
  id: string
  title: string
  preview: string
  modelId: string
  messages: number
  updatedAt: string
}

export type Invoice = {
  id: string
  date: string
  amount: number
  status: 'Paid' | 'Pending'
}

export type Account = {
  name: string
  email: string
  company: string
  role: string
  plan: 'Starter' | 'Pro' | 'Enterprise'
  monthlyTokenLimit: number
  cardBrand: string
  cardLast4: string
  cardExpiry: string
  renewsOn: string
}
