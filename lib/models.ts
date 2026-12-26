export type ModelTier = 'Flagship' | 'Balanced' | 'Fast' | 'Open weights'

export type ModelInfo = {
  id: string
  name: string
  provider: string
  tier: ModelTier
  description: string
  context: string
  speed: number
  intelligence: number
  inputPrice: number
  outputPrice: number
  capabilities: string[]
}

export const GEMINI_MODEL_ID = 'google/gemini-3.5-flash-lite'

export const MODELS: ModelInfo[] = [
  {
    id: 'anthropic/claude-sonnet-5.5',
    name: 'Claude Sonnet 5.5',
    provider: 'Anthropic',
    tier: 'Flagship',
    description: 'Exceptional reasoning and writing with careful, steerable behavior for complex work.',
    context: '1M',
    speed: 3,
    intelligence: 5,
    inputPrice: 3,
    outputPrice: 15,
    capabilities: ['Reasoning', 'Code', 'Vision'],
  },
  {
    id: 'openai/gpt-5.2',
    name: 'GPT-5.2',
    provider: 'OpenAI',
    tier: 'Flagship',
    description: 'A versatile frontier model for agents, tool use, and multimodal understanding.',
    context: '400K',
    speed: 3,
    intelligence: 5,
    inputPrice: 1.75,
    outputPrice: 14,
    capabilities: ['Tools', 'Vision', 'Reasoning'],
  },
  {
    id: GEMINI_MODEL_ID,
    name: 'Gemini 3.5 Flash Lite',
    provider: 'Google',
    tier: 'Fast',
    description: 'Google Gemini 3.5 Flash Lite connected directly for the KYLOOT experimental preview.',
    context: '1M',
    speed: 5,
    intelligence: 4,
    inputPrice: 0.3,
    outputPrice: 2.5,
    capabilities: ['Vision', 'Audio', 'Long context'],
  },
  {
    id: 'mistral/mistral-large-4',
    name: 'Mistral Large 4',
    provider: 'Mistral',
    tier: 'Balanced',
    description: 'European-built model with strong multilingual fluency and precise instruction following.',
    context: '256K',
    speed: 4,
    intelligence: 4,
    inputPrice: 2,
    outputPrice: 6,
    capabilities: ['Multilingual', 'Code', 'Tools'],
  },
  {
    id: 'deepseek/deepseek-v4-pro',
    name: 'DeepSeek V4 Pro',
    provider: 'DeepSeek',
    tier: 'Open weights',
    description: 'Open-weight reasoning model with excellent math and coding performance per dollar.',
    context: '128K',
    speed: 3,
    intelligence: 4,
    inputPrice: 0.55,
    outputPrice: 2.2,
    capabilities: ['Reasoning', 'Math', 'Code'],
  },
  {
    id: 'anthropic/claude-haiku-5.5',
    name: 'Claude Haiku 5.5',
    provider: 'Anthropic',
    tier: 'Fast',
    description: 'Near-instant responses for classification, extraction, and real-time assistants.',
    context: '200K',
    speed: 5,
    intelligence: 3,
    inputPrice: 0.8,
    outputPrice: 4,
    capabilities: ['Speed', 'Extraction', 'Vision'],
  },
]

export const DEFAULT_MODEL_ID = GEMINI_MODEL_ID

export const MODEL_IDS = MODELS.map((m) => m.id)

export function getModel(id: string | undefined | null) {
  return MODELS.find((m) => m.id === id)
}
