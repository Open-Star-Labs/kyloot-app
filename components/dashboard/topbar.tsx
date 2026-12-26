'use client'

import { Bell, LogOut, Menu, Search, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Logo } from '@/components/logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { signOut } from '@/lib/api/auth'
import { isApiConfigured } from '@/lib/api/client'
import { ALL_NAV_ITEMS } from './nav-items'
import { isActivePath, SidebarNav } from './sidebar'

export function Topbar({ accountName, accountInitials }: { accountName: string; accountInitials: string }) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const current = [...ALL_NAV_ITEMS].reverse().find((i) => isActivePath(pathname, i.href))

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    setSignOutError('')
    try {
      await signOut()
      window.location.assign('/login')
    } catch {
      setSignOutError('Sign out failed. Please try again.')
      setSigningOut(false)
    }
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur-xl md:px-8">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex size-9 items-center justify-center rounded-lg border border-border lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="size-4" />
        </button>

        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden max-w-48 truncate text-muted-foreground sm:inline">{accountName}</span>
          <span className="hidden text-muted-foreground sm:inline" aria-hidden="true">/</span>
          <span className="truncate font-medium">{current?.label ?? 'Overview'}</span>
        </div>

        {!isApiConfigured && (
          <span className="hidden rounded-full border border-highlight/40 bg-highlight/10 px-2.5 py-0.5 text-xs font-medium md:inline">
            Demo data
          </span>
        )}

        <div className="ml-auto flex items-center gap-2">
          <label className="relative hidden md:block">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search…"
              className="h-9 w-56 rounded-lg border border-input bg-card pr-12 pl-9 text-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-primary/15"
            />
            <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-border px-1.5 font-mono text-[10px] text-muted-foreground">
              ⌘K
            </kbd>
          </label>
          <button
            type="button"
            className="relative inline-flex size-9 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Notifications"
          >
            <Bell className="size-4" />
          </button>
          <ThemeToggle />
          <Link
            href="/dashboard/settings"
            className="inline-flex size-9 items-center justify-center rounded-full bg-primary font-heading text-xs font-semibold text-primary-foreground"
            aria-label={`Account settings for ${accountName}`}
          >
            {accountInitials}
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{signingOut ? 'Signing out…' : 'Sign out'}</span>
          </button>
        </div>
      </header>
      {signOutError && (
        <p role="alert" className="border-b border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive md:px-8">
          {signOutError}
        </p>
      )}

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button
            type="button"
            className="absolute inset-0 bg-brand-navy/50 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          />
          <div className="animate-in slide-in-from-left relative flex h-full w-72 flex-col bg-sidebar shadow-2xl duration-300">
            <div className="flex h-16 items-center justify-between px-5">
              <Logo />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-accent"
                aria-label="Close navigation"
              >
                <X className="size-4" />
              </button>
            </div>
            <SidebarNav onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  )
}
