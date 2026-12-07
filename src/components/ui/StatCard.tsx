import { clsx } from 'clsx'
import { Info, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export interface StatCardProps {
  label: string
  value: string
  unit?: string
  icon: LucideIcon
  helper?: ReactNode
  hint?: string
  tone?: 'default' | 'ok' | 'warn' | 'danger' | 'info'
  className?: string
}

const TONES: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'text-strong',
  ok: 'text-ok',
  warn: 'text-warn',
  danger: 'text-danger',
  info: 'text-blue-600',
}

export function StatCard({
  label,
  value,
  unit,
  icon: Icon,
  helper,
  hint,
  tone = 'default',
  className,
}: StatCardProps) {
  return (
    <div className={clsx('card flex flex-col gap-2 p-4', className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-1 text-[13px] font-medium text-muted">
          {label}
          {hint && (
            <span
              role="img"
              aria-label={hint}
              title={hint}
              tabIndex={0}
              className="rounded-full text-subtle focus-ring"
            >
              <Info aria-hidden="true" className="h-3.5 w-3.5" />
            </span>
          )}
        </p>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-blue-50 text-blue-600">
          <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
        </span>
      </div>

      <p className={clsx('flex items-baseline gap-1 text-kpi-compact tabular', TONES[tone])}>
        {value}
        {unit && <span className="text-sm font-medium text-muted">{unit}</span>}
      </p>

      {helper && <p className="text-caption text-muted">{helper}</p>}
    </div>
  )
}
