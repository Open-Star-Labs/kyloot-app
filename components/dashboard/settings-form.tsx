'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { Panel } from './primitives'

type Profile = {
  name?: string
  email?: string
}

export function SettingsForm({ account }: { account: Profile }) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const displayName = account.name?.trim() || 'KYLOOT user'
  const initials = (account.name?.trim() || account.email?.trim() || 'KY')
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'KY'

  return (
    <div className="flex flex-col gap-6">
      <Panel title="Profile" description="Your identity is read from your secure KYLOOT account.">
        <div className="flex flex-col gap-4 p-5 md:p-6">
          <div className="flex items-center gap-4">
            <span className="inline-flex size-14 items-center justify-center rounded-full bg-primary font-heading text-lg font-semibold text-primary-foreground">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate font-medium">{displayName}</p>
              <p className="truncate text-sm text-muted-foreground">{account.email || 'No email available'}</p>
            </div>
          </div>
          <p className="text-sm leading-6 text-muted-foreground">
            Profile editing and avatar uploads are not connected yet. This page shows your real signed-in account details and will not display or save placeholder profile data.
          </p>
        </div>
      </Panel>

      <Panel title="Appearance" description="Your theme preference is stored by this browser.">
        <div className="grid grid-cols-3 gap-3 p-5 md:p-6" role="radiogroup" aria-label="Theme">
          {[
            { value: 'light', label: 'Light', icon: Sun },
            { value: 'dark', label: 'Dark', icon: Moon },
            { value: 'system', label: 'System', icon: Monitor },
          ].map(({ value, label, icon: Icon }) => {
            const active = mounted && theme === value
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTheme(value)}
                className={cn(
                  'flex flex-col items-center gap-2 rounded-xl border p-4 text-sm transition-all',
                  active ? 'border-primary bg-primary/5 ring-4 ring-primary/10' : 'border-border hover:bg-accent',
                )}
              >
                <Icon className={cn('size-5', active && 'text-primary')} aria-hidden="true" />
                {label}
              </button>
            )
          })}
        </div>
      </Panel>

      <Panel title="Notifications" description="Notification preferences are not connected to a saved settings service yet.">
        <p className="p-5 text-sm leading-6 text-muted-foreground md:p-6">
          Usage alerts, product updates, and weekly summaries will become configurable when notification delivery and preference storage are ready.
        </p>
      </Panel>

      <Panel title="Danger zone">
        <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center md:p-6">
          <div>
            <p className="text-sm font-medium">Delete workspace</p>
            <p className="text-sm text-muted-foreground">Workspace deletion is not available until secure data and ownership handling are implemented.</p>
          </div>
          <button type="button" disabled className="inline-flex h-9 cursor-not-allowed items-center rounded-lg border border-destructive/30 px-3.5 text-sm font-medium text-destructive opacity-50">
            Not available yet
          </button>
        </div>
      </Panel>
    </div>
  )
}
