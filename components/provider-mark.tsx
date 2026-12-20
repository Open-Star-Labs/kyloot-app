import { cn } from '@/lib/utils'

const tones: Record<string, string> = {
  Anthropic: 'bg-highlight/15 text-highlight',
  OpenAI: 'bg-foreground/10 text-foreground',
  Google: 'bg-primary/15 text-primary',
  Mistral: 'bg-highlight/15 text-highlight',
  DeepSeek: 'bg-primary/15 text-primary',
}

export function ProviderMark({ provider, className }: { provider: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-xl font-heading text-sm font-semibold',
        tones[provider] ?? 'bg-accent text-foreground',
        className,
      )}
      aria-hidden="true"
    >
      {provider.slice(0, 2)}
    </span>
  )
}

export function Meter({ value, max = 5, label }: { value: number; max?: number; label: string }) {
  return (
    <div className="flex items-center gap-1" role="img" aria-label={`${label}: ${value} of ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={cn('h-1.5 w-4 rounded-full', i < value ? 'bg-primary' : 'bg-border')} />
      ))}
    </div>
  )
}
