import Image from 'next/image'
import Link from 'next/link'
import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn('relative inline-block size-7 shrink-0 overflow-hidden rounded-lg bg-white', className)}>
      <Image
        src="/brand/kylot-horizontal-color-2048.png"
        alt=""
        fill
        sizes="28px"
        className="object-cover object-left"
      />
    </span>
  )
}

export function Logo({ className, href = '/' }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      aria-label="Kyloot home"
      className={cn('inline-flex items-center rounded-lg bg-white px-2 py-1', className)}
    >
      <span className="relative block h-7 w-[132px] shrink-0 sm:w-[146px]">
        <Image
          src="/brand/kylot-horizontal-color-2048.png"
          alt="Kyloot"
          fill
          priority
          sizes="(max-width: 640px) 132px, 146px"
          className="object-contain"
        />
      </span>
    </Link>
  )
}
