'use client'

import { ArrowRight, Check } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Meter, ProviderMark } from '@/components/provider-mark'
import { MODELS, type ModelTier } from '@/lib/models'
import { cn } from '@/lib/utils'

const FILTERS: ('All' | ModelTier)[] = ['All', 'Flagship', 'Balanced', 'Fast', 'Open weights']

export function ModelBrowser() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All')
  const [selected, setSelected] = useState(MODELS[0].id)
  const list = filter === 'All' ? MODELS : MODELS.filter((m) => m.tier === filter)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by tier">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-sm transition-colors',
              filter === f ? 'border-transparent bg-inverse text-inverse-foreground' : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="radiogroup" aria-label="Default model">
        {list.map((m) => {
          const active = selected === m.id
          return (
            <div
              key={m.id}
              className={cn(
                'flex flex-col gap-5 rounded-2xl border bg-card p-5 transition-all',
                active ? 'border-primary shadow-lg shadow-primary/10 ring-4 ring-primary/10' : 'border-border hover:border-primary/30',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ProviderMark provider={m.provider} />
                  <div>
                    <h3 className="font-sans text-base font-semibold tracking-normal">{m.name}</h3>
                    <p className="font-mono text-xs text-muted-foreground">{m.id}</p>
                  </div>
                </div>
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={`Set ${m.name} as default`}
                  onClick={() => setSelected(m.id)}
                  className={cn(
                    'inline-flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors',
                    active ? 'border-primary bg-primary text-primary-foreground' : 'border-input hover:border-primary',
                  )}
                >
                  {active && <Check className="size-3.5" />}
                </button>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{m.description}</p>
              <ul className="flex flex-wrap gap-1.5">
                {m.capabilities.map((c) => (
                  <li key={c} className="rounded-md bg-accent px-2 py-0.5 text-xs">
                    {c}
                  </li>
                ))}
              </ul>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-4 text-xs">
                <div className="flex flex-col gap-1">
                  <dt className="text-muted-foreground">Speed</dt>
                  <dd><Meter value={m.speed} label="Speed" /></dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-muted-foreground">Intelligence</dt>
                  <dd><Meter value={m.intelligence} label="Intelligence" /></dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-muted-foreground">Context</dt>
                  <dd className="font-mono text-sm">{m.context}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-muted-foreground">Price / 1M in · out</dt>
                  <dd className="font-mono text-sm">${m.inputPrice} · ${m.outputPrice}</dd>
                </div>
              </dl>
              <Link
                href={`/dashboard/chat?model=${encodeURIComponent(m.id)}`}
                className="group mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary"
              >
                Try in chat
                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </div>
          )
        })}
      </div>
    </div>
  )
}
