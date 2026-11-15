import { clsx } from 'clsx'
import type { ReactNode } from 'react'

export type BadgeTone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral'

export interface BadgeProps {
  tone?: BadgeTone
  icon?: ReactNode
  children: ReactNode
  className?: string
  title?: string
}

const tones: Record<BadgeTone, string> = {
  ok: 'bg-ok-bg text-ok border-ok-border',
  warn: 'bg-warn-bg text-warn border-warn-border',
  danger: 'bg-danger-bg text-danger border-danger-border',
  info: 'bg-info-bg text-info border-info-border',
  neutral: 'bg-neutral-bg text-neutral border-neutral-border',
}

export function Badge({ tone = 'neutral', icon, children, className, title }: BadgeProps) {
  return (
    <span
      title={title}
      className={clsx(
        'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-caption font-semibold',
        tones[tone],
        className,
      )}
    >
      {icon && (
        <span aria-hidden="true" className="flex h-3.5 w-3.5 items-center justify-center">
          {icon}
        </span>
      )}
      {children}
    </span>
  )
}
