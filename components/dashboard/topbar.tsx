'use client'

import { Menu, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Logo } from '@/components/logo'
import { ThemeToggle } from '@/components/theme-toggle'
import type { CurrentAccount } from '@/lib/server/account'
import { ALL_NAV_ITEMS } from './nav-items'
import { isActivePath, SidebarNav } from './sidebar'

export function Topbar({ account }: { account: CurrentAccount }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const current = [...ALL_NAV_ITEMS].reverse().find((i) => isActivePath(pathname, i.href))

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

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
          <span className="truncate font-medium">{current?.label ?? 'KYLOOT'}</span>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <Link
            href="/dashboard/settings"
            className="flex min-w-0 items-center gap-2"
            aria-label={`Account settings for ${account.displayName}`}
          >
            <span className="hidden max-w-48 min-w-0 flex-col items-end leading-tight xl:flex">
              <span dir="auto" className="max-w-full truncate text-sm font-medium">{account.displayName}</span>
              {account.name && <span className="max-w-full truncate text-xs text-muted-foreground">{account.email}</span>}
            </span>
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-heading text-xs font-semibold text-primary-foreground">
              {account.initials}
            </span>
          </Link>
        </div>
      </header>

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
