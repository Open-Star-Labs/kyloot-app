import { ArrowRight, KeyRound, MessageSquareText, Settings2, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { PageContainer, PageHeader, Panel, buttonStyles } from '@/components/dashboard/primitives'
import { appwriteRequest, SESSION_COOKIE } from '@/lib/server/appwrite'

export const metadata = { title: 'Workspace' }

type AppwriteAccount = {
  name?: string
  email?: string
}

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ welcome?: string; verification?: string }> }) {
  const { welcome, verification } = await searchParams
  const cookieStore = await cookies()
  const session = cookieStore.get(SESSION_COOKIE)?.value
  const account = session
    ? await appwriteRequest<AppwriteAccount>('/account', { session })
    : null
  const displayName = account?.name?.trim() || 'there'

  return (
    <PageContainer>
      <PageHeader
        title={`Welcome, ${displayName}`}
        description="Your KYLOOT workspace is ready. Choose where you would like to start."
        actions={
          <Link href="/dashboard/chat" className={buttonStyles.primary}>
            <MessageSquareText className="size-4" aria-hidden="true" />
            Start a chat
          </Link>
        }
      />

      {welcome === '1' && (
        <div role="status" className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm leading-6">
          {verification === 'sent'
            ? 'Your account is ready. Check your email for the verification link.'
            : verification === 'unavailable'
              ? 'Your account is ready, but the verification email could not be sent yet. You can request it again after signing in.'
              : 'Your account is ready.'}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-center md:p-8">
          <div className="flex flex-col gap-3">
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Your AI workspace
            </span>
            <div className="space-y-1">
              <h2 className="text-xl font-semibold tracking-tight">Make space for better ideas.</h2>
              <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
                Connect an AI provider to start using models in KYLOOT. Your account is signed in, but usage analytics and conversation history will appear here once their live services are connected.
              </p>
            </div>
            {account?.email && <p className="text-xs text-muted-foreground">Signed in as {account.email}</p>}
          </div>
          <Link href="/dashboard/api" className={buttonStyles.secondary}>
            <KeyRound className="size-4" aria-hidden="true" />
            View API setup status
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="AI Chat" description="Start a conversation with an available model.">
          <div className="flex items-center justify-between gap-4 p-5">
            <div className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
              <MessageSquareText className="size-5" aria-hidden="true" />
            </div>
            <Link href="/dashboard/chat" className="text-sm font-medium text-primary hover:underline">
              Open chat
            </Link>
          </div>
        </Panel>
        <Panel title="Workspace settings" description="Manage your account and personal preferences.">
          <div className="flex items-center justify-between gap-4 p-5">
            <div className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
              <Settings2 className="size-5" aria-hidden="true" />
            </div>
            <Link href="/dashboard/settings" className="text-sm font-medium text-primary hover:underline">
              Open settings
            </Link>
          </div>
        </Panel>
      </div>

      <Panel title="Your activity" description="Live usage and recent conversations will appear here.">
        <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-accent text-muted-foreground">
            <Sparkles className="size-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium">No live activity yet</p>
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            Demo metrics and sample conversations are intentionally hidden. Once the live services are connected, this area will show your real workspace activity.
          </p>
        </div>
      </Panel>
    </PageContainer>
  )
}
