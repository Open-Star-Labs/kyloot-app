'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'
import type { CurrentAccount } from '@/lib/server/account'
import { cn } from '@/lib/utils'
import { Panel } from './primitives'

const inputClass =
  'h-10 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 md:text-sm'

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

    </div>
  )
}
