import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'
import { readChatQuota } from '@/lib/server/rate-limit'
import { listProviderConnections } from '@/lib/server/provider-connections'

export const runtime = 'nodejs'

export async function GET() {
  const session = (await cookies()).get(SESSION_COOKIE)?.value
  if (!session) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  try {
    const account = await appwriteRequest<{ $id: string }>('/account', { session })
    const [quota, providers] = await Promise.all([
      readChatQuota(account.$id),
      listProviderConnections(account.$id),
    ])
    return NextResponse.json({ quota, personalProviders: providers.filter((provider) => provider.status === 'active').map((provider) => provider.providerId) })
  } catch {
    return NextResponse.json({ error: 'Usage information is temporarily unavailable.' }, { status: 503 })
  }
}
