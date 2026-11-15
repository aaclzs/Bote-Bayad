import { clsx } from 'clsx'
import { AlertTriangle, CheckCircle2, CircleHelp, XCircle } from 'lucide-react'

import { formatDateTime, formatRelative } from '@/lib/time'

import { Badge } from './Badge'

export type GaugeStatus = 'ok' | 'low' | 'empty' | 'full' | 'unknown'

const STATUS_BADGE: Record<
  GaugeStatus,
  { tone: 'ok' | 'warn' | 'danger' | 'neutral'; label: string; icon: JSX.Element }
> = {
  ok: { tone: 'ok', label: 'OK', icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
  low: { tone: 'warn', label: 'LOW', icon: <AlertTriangle className="h-3.5 w-3.5" /> },
  empty: { tone: 'danger', label: 'EMPTY', icon: <XCircle className="h-3.5 w-3.5" /> },
  full: { tone: 'danger', label: 'FULL', icon: <XCircle className="h-3.5 w-3.5" /> },
  unknown: { tone: 'neutral', label: 'Unknown', icon: <CircleHelp className="h-3.5 w-3.5" /> },
}

const FILL_CLASS: Record<GaugeStatus, string> = {
  ok: 'bg-blue-500',
  low: 'bg-warn',
  full: 'bg-danger',
  empty: 'bg-danger',
  unknown: 'bg-neutral',
}

export interface GaugeProps {
  label: string
  value: number | null
  status: GaugeStatus
  thresholdPct: number
  thresholdLabel: string
  updatedAt: string | null
  offline: boolean
  estimated?: boolean
  detail?: string
}

export function Gauge({
  label,
  value,
  status,
  thresholdPct,
  thresholdLabel,
  updatedAt,
  offline,
  estimated = false,
  detail,
}: GaugeProps) {
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value))
  const badge = STATUS_BADGE[status]

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-section-title text-strong">{label}</h2>
        {estimated && (
          <span className="rounded-full border border-neutral-border bg-neutral-bg px-2 py-0.5 text-[11px] font-semibold text-neutral">
            Estimated
          </span>
        )}
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-2">
        <p className="flex items-baseline gap-1 text-kpi-compact tabular text-strong">
          {value === null ? '—' : Math.round(value)}
          {value !== null && <span className="text-base font-medium text-muted">%</span>}
        </p>
        <Badge tone={badge.tone} icon={badge.icon}>
          {badge.label}
        </Badge>
      </div>

      <div className="relative mt-4 pb-6">
        <div
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value === null ? undefined : Math.round(pct)}
          aria-label={`${label} ${value === null ? 'unknown' : Math.round(pct)} percent, status ${badge.label}`}
          className="h-2.5 w-full overflow-hidden rounded-full bg-neutral-bg"
        >
          <div
            className={clsx(
              'h-full rounded-full transition-[width] duration-[400ms] ease-out',
              offline ? 'bg-subtle' : FILL_CLASS[status],
            )}
            style={{ width: `${pct}%` }}
          />
        </div>

        <span
          aria-hidden="true"
          className="absolute -top-[3px] h-4 w-[2px] rounded-full bg-border-strong"
          style={{ left: `${thresholdPct}%` }}
        />
        <span
          className="absolute top-4 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium text-subtle"
          style={{ left: `${thresholdPct}%` }}
        >
          {thresholdLabel}
        </span>
      </div>

      <p className="mt-3 text-caption text-muted">
        {offline ? 'Last known' : 'as of'}{' '}
        <span className="tabular" title={updatedAt ? formatDateTime(updatedAt) : undefined}>
          {updatedAt ? formatRelative(updatedAt) : '—'}
        </span>
      </p>
      {detail && <p className="mt-0.5 text-[11.5px] text-subtle">{detail}</p>}
    </div>
  )
}
