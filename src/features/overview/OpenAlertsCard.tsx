import {
  Check,
  CheckCheck,
  Droplet,
  Droplets,
  Trash2,
  TriangleAlert,
  WifiOff,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { formatDateTime, formatRelative } from '@/lib/time'
import type { Alert, AlertType, SmsStatus } from '@/lib/mock/types'

const TYPE_LABEL: Record<AlertType, string> = {
  jug_low: 'Water jug low',
  jug_empty: 'Water jug empty',
  bin_full: 'Collection bin full',
  device_offline: 'Device offline',
  sensor_error: 'Sensor error',
}

const TYPE_ICON: Record<AlertType, ComponentType<{ className?: string }>> = {
  jug_low: Droplet,
  jug_empty: Droplets,
  bin_full: Trash2,
  device_offline: WifiOff,
  sensor_error: TriangleAlert,
}

const SMS_META: Record<
  SmsStatus,
  { tone: 'ok' | 'danger' | 'info' | 'neutral'; label: string; title?: string }
> = {
  sent: { tone: 'ok', label: 'SMS sent' },
  failed: { tone: 'danger', label: 'SMS failed' },
  pending: { tone: 'info', label: 'SMS pending' },
  not_applicable: {
    tone: 'neutral',
    label: 'SMS N/A',
    title: 'A machine that cannot be reached cannot send an SMS either.',
  },
}

function severityCircle(severity: Alert['severity']): string {
  if (severity === 'critical') return 'bg-danger-bg text-danger'
  if (severity === 'warning') return 'bg-warn-bg text-warn'
  return 'bg-info-bg text-info'
}

export function OpenAlertsCard({
  alerts,
  now,
  onAcknowledge,
}: {
  alerts: Alert[]
  now: number
  onAcknowledge: (id: string) => void
}) {
  return (
    <Card
      title="Open alerts"
      action={
        <Link to="/alerts" className="text-caption font-semibold text-blue-600 hover:underline">
          View all
        </Link>
      }
      className="h-full"
    >
      {alerts.length > 0 && (
        <ul className="flex flex-col divide-y divide-border">
          {alerts.map((alert) => {
            const Icon = TYPE_ICON[alert.type]
            const sms = SMS_META[alert.smsStatus]
            return (
              <li key={alert.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${severityCircle(alert.severity)}`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-strong">
                    {TYPE_LABEL[alert.type]}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-caption text-muted">
                    {alert.message ?? 'Reported by the machine.'}
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge tone={sms.tone} title={sms.title}>
                      {sms.label}
                    </Badge>
                    {alert.acknowledgedAt ? (
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-blue-600">
                        <CheckCheck aria-hidden="true" className="h-3.5 w-3.5" />
                        Acknowledged
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        leadingIcon={<Check className="h-3.5 w-3.5" />}
                        onClick={() => onAcknowledge(alert.id)}
                        className="h-7 px-2"
                      >
                        Acknowledge
                      </Button>
                    )}
                  </div>
                </div>

                <span
                  className="shrink-0 whitespace-nowrap text-[11.5px] tabular text-subtle"
                  title={formatDateTime(alert.occurredAt)}
                >
                  {formatRelative(alert.occurredAt, new Date(now))}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
