import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function PageContainer({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 md:px-8 md:py-10', className)}>{children}</div>
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold md:text-3xl">{title}</h1>
        {description && <p className="max-w-2xl leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string
  description?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn('flex flex-col rounded-2xl border border-border bg-card', className)}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 md:px-6">
          <div className="flex flex-col gap-0.5">
            {title && <h2 className="font-sans text-base font-semibold tracking-normal">{title}</h2>}
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function StatCard({
  label,
  value,
  delta,
  icon: Icon,
  positive = true,
}: {
  label: string
  value: string
  delta?: string
  icon: LucideIcon
  positive?: boolean
}) {
  return (
    <div className="group flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 transition-shadow hover:shadow-lg hover:shadow-primary/5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        <span className="inline-flex size-8 items-center justify-center rounded-lg bg-accent text-primary">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <div className="flex items-end justify-between gap-2">
        <p className="font-heading text-3xl font-semibold tracking-tight">{value}</p>
        {delta && (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              positive ? 'bg-primary/10 text-primary' : 'bg-highlight/15 text-foreground',
            )}
          >
            {delta}
          </span>
        )}
      </div>
    </div>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'primary' | 'highlight' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        tone === 'primary' && 'bg-primary/10 text-primary',
        tone === 'highlight' && 'bg-highlight/15 text-foreground',
        tone === 'neutral' && 'bg-accent text-muted-foreground',
      )}
    >
      {children}
    </span>
  )
}

export const buttonStyles = {
  primary:
    'inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-all hover:brightness-110 disabled:opacity-60',
  secondary:
    'inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium transition-colors hover:bg-accent disabled:opacity-60',
}
