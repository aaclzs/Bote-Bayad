import { clsx } from 'clsx'
import { Droplets, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export interface EmptyStateProps {
  title?: string
  description?: ReactNode
  icon?: LucideIcon
  action?: ReactNode
  className?: string
}

export function EmptyState({
  title = 'No data yet',
  description,
  icon: Icon = Droplets,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div className={clsx('flex flex-col items-center justify-center px-6 py-10 text-center', className)}>
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50">
        <Icon aria-hidden="true" className="h-6 w-6 text-blue-300" strokeWidth={1.5} />
      </span>
      <p className="mt-3 text-sm font-semibold text-strong">{title}</p>
      {description && <p className="mt-1 max-w-sm text-caption text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
