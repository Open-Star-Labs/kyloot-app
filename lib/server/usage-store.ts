import { appwriteRequest } from './appwrite'

const DATABASE = 'kyloot_core'
const TABLE = 'usage_events'

export async function recordTokenUsage(input: {
  ownerId: string
  modelId: string
  provider: string
  inputTokens: number
  outputTokens: number
  status: 'completed' | 'estimated'
}) {
  const apiKey = process.env.APPWRITE_API_KEY
  if (!apiKey) throw new Error('APPWRITE_ADMIN_KEY_MISSING')
  const now = new Date().toISOString()
  const role = `user:${input.ownerId}`
  await appwriteRequest(
    `/tablesdb/${DATABASE}/tables/${TABLE}/rows`,
    {
      method: 'POST',
      apiKey,
      body: {
        rowId: crypto.randomUUID(),
        data: {
          owner_id: input.ownerId,
          model_id: input.modelId,
          provider: input.provider,
          input_tokens: Math.max(0, Math.floor(input.inputTokens)),
          output_tokens: Math.max(0, Math.floor(input.outputTokens)),
          status: input.status,
          created_at: now,
        },
        permissions: [`read("${role}")`],
      },
    },
  )
}
