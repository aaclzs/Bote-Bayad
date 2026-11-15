import { clsx } from 'clsx'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

export interface KpiCardProps {
  label: string
  value: string
  unit?: string
  icon: LucideIcon
  to: string
  helper?: React.ReactNode
  footer?: React.ReactNode
  className?: string
}

export function KpiCard({
  label,
  value,
  unit,
  icon: Icon,
  to,
  helper,
  footer,
  className,
}: KpiCardProps) {
  return (
    <Link
      to={to}
      className={clsx(
        'card group flex flex-col gap-3 p-5 transition-all duration-150 ease-smooth hover:-translate-y-0.5 hover:shadow-pop focus-ring',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-card-label text-muted">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-blue-50 text-blue-600">
          <Icon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </span>
      </div>

      <p className="flex items-baseline gap-1.5 text-kpi tabular text-strong">
        {value}
        {unit && <span className="text-base font-medium text-muted">{unit}</span>}
      </p>

      {helper && <p className="text-caption text-muted">{helper}</p>}
      {footer}
    </Link>
  )
}
