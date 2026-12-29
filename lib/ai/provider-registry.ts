export type ChatProviderStatus = 'available' | 'pending_review'

export type ChatProvider = {
  id: 'google' | 'deepseek' | 'groq' | 'openrouter'
  name: string
  status: ChatProviderStatus
  statusLabel: string
  note: string
}

export type ChatModel = {
  id: string
  name: string
  providerId: ChatProvider['id']
  apiModel: string | null
  status: ChatProviderStatus
}

export const CHAT_PROVIDERS: ChatProvider[] = [
  {
    id: 'google',
    name: 'Google Gemini',
    status: 'available',
    statusLabel: 'Available',
    note: 'Configured through the server-side GEMINI_API_KEY environment variable.',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    status: 'pending_review',
    statusLabel: 'Pending review',
    note: 'Adapter is not enabled in the production chat route yet.',
  },
  {
    id: 'groq',
    name: 'Groq',
    status: 'available',
    statusLabel: 'Available',
    note: 'Configured through the server-side GROQ_API_KEY environment variable.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    status: 'available',
    statusLabel: 'Available',
    note: 'Free models only, through the server-side OPENROUTER_API_KEY environment variable.',
  },
]

export const CHAT_MODELS: ChatModel[] = [
  {
    id: 'google/gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash-Lite',
    providerId: 'google',
    apiModel: 'gemini-3.5-flash-lite',
    status: 'available',
  },
  {
    id: 'google/gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    providerId: 'google',
    apiModel: 'gemini-3.8-flash',
    status: 'available',
  },
  {
    id: 'deepseek/deepseek-flash',
    name: 'DeepSeek Flash',
    providerId: 'deepseek',
    apiModel: null,
    status: 'pending_review',
  },
  {
    id: 'groq/gpt-oss-120b',
    name: 'Groq · GPT-OSS 120B',
    providerId: 'groq',
    apiModel: 'openai/gpt-oss-120b',
    status: 'available',
  },
  {
    id: 'groq/gpt-oss-20b',
    name: 'Groq · GPT-OSS 20B',
    providerId: 'groq',
    apiModel: 'openai/gpt-oss-20b',
    status: 'available',
  },
  {
    id: 'openrouter/free',
    name: 'OpenRouter · Free',
    providerId: 'openrouter',
    // OpenRouter's router that only picks zero-cost models.
    apiModel: 'openrouter/free',
    status: 'available',
  },
]

export const DEFAULT_CHAT_MODEL_ID = 'google/gemini-3.5-flash-lite'

export function getChatModel(modelId: string | undefined | null) {
  return CHAT_MODELS.find((model) => model.id === modelId)
}

export function getReadyChatModel(
  modelId: string | undefined | null,
): (ChatModel & { apiModel: string }) | undefined {
  const model = getChatModel(modelId)
  if (!model || model.status !== 'available' || !model.apiModel) return undefined
  return { ...model, apiModel: model.apiModel }
}
