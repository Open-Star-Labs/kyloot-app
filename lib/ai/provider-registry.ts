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
    status: 'available',
    statusLabel: 'Available',
    note: 'Configured through the server-side DEEPSEEK_API_KEY environment variable.',
  },
  {
    id: 'groq',
    name: 'Groq',
    status: 'pending_review',
    statusLabel: 'Pending review',
    note: 'Provider adapter is prepared as a future integration; no requests are sent.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    status: 'pending_review',
    statusLabel: 'Pending review',
    note: 'Provider adapter is prepared as a future integration; no requests are sent.',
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
    apiModel: 'deepseek-flash',
    status: 'available',
  },
  {
    id: 'groq/pending-model',
    name: 'Groq models',
    providerId: 'groq',
    apiModel: null,
    status: 'pending_review',
  },
  {
    id: 'openrouter/pending-model',
    name: 'OpenRouter models',
    providerId: 'openrouter',
    apiModel: null,
    status: 'pending_review',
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
