'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'
import type { CurrentAccount } from '@/lib/server/account'
import { cn } from '@/lib/utils'
import { Panel } from './primitives'

const inputClass =
  'h-10 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 md:text-sm'

function Toggle({ label, description, defaultOn }: { label: string; description: string; defaultOn?: boolean }) {
  const [on, setOn] = useState(Boolean(defaultOn))
  return (
    <div className="flex items-center justify-between gap-6 px-5 py-4 md:px-6">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => setOn((v) => !v)}
        className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', on ? 'bg-primary' : 'bg-input')}
      >
        <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-card shadow transition-transform', on && 'translate-x-5')} />
      </button>
    </div>
  )
}

export function SettingsForm({ account }: { account: CurrentAccount }) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  return (
    <div className="flex flex-col gap-6">
      <Panel title="Profile" description="The account you are signed in with.">
        <div className="flex flex-col gap-5 p-5 md:p-6">
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-primary font-heading text-lg font-semibold text-primary-foreground">
            {account.initials}
          </span>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Full name</span>
              <input dir="auto" value={account.name} placeholder="Not set" readOnly className={inputClass} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Email</span>
              <input type="email" value={account.email} readOnly className={inputClass} />
            </label>
          </div>
        </div>
      </Panel>

      <Panel title="Appearance">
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

      <Panel title="Notifications">
        <div className="divide-y divide-border">
          <Toggle label="Usage alerts" description="Email me when I reach 80% of my token allowance." defaultOn />
          <Toggle label="Product updates" description="New models, features, and changelog highlights." defaultOn />
          <Toggle label="Weekly digest" description="A summary of workspace activity every Monday." />
        </div>
      </Panel>

      <Panel title="Danger zone">
        <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center md:p-6">
          <div>
            <p className="text-sm font-medium">Delete workspace</p>
            <p className="text-sm text-muted-foreground">Permanently remove all keys, conversations, and usage data.</p>
          </div>
          <button type="button" className="inline-flex h-9 items-center rounded-lg border border-destructive/40 px-3.5 text-sm font-medium text-destructive hover:bg-destructive/10">
            Delete workspace
          </button>
        </div>
      </Panel>
    </div>
  )
}
