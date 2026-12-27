import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'

export type CurrentAccount = { name: string; email: string; displayName: string; initials: string }

// The signed-in Appwrite user (Google or email/password). Cached per request, so the
// layout and the page share one Appwrite call. Redirects to /login without a valid session.
export const requireAccount = cache(async (): Promise<CurrentAccount> => {
  const session = (await cookies()).get(SESSION_COOKIE)?.value
  if (!session) redirect('/login')

  let user: { name?: string; email?: string }
  try {
    user = await appwriteRequest('/account', { session })
  } catch {
    redirect('/login')
  }

  const name = user.name?.trim() ?? ''
  const email = user.email?.trim() ?? ''
  const displayName = name || email || 'Account'
  const words = (name || email.split('@')[0]).split(/[\s._-]+/).filter(Boolean)
  const initials = words.slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase() || '?'

  return { name, email, displayName, initials }
})
