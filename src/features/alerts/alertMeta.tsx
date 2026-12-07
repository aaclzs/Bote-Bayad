import {
  CheckCircle2,
  Clock3,
  Droplet,
  Droplets,
  MinusCircle,
  Trash2,
  TriangleAlert,
  WifiOff,
  XCircle,
} from 'lucide-react'
import type { ComponentType } from 'react'

import type { BadgeTone } from '@/components/ui/Badge'
import type { AlertType, Severity, SmsStatus } from '@/lib/mock/types'

export const ALERT_TYPE_LABEL: Record<AlertType, string> = {
  jug_low: 'Water jug low',
  jug_empty: 'Water jug empty',
  bin_full: 'Collection bin full',
  device_offline: 'Device offline',
  sensor_error: 'Sensor error',
}

export const ALERT_TYPE_ICON: Record<AlertType, ComponentType<{ className?: string }>> = {
  jug_low: Droplet,
  jug_empty: Droplets,
  bin_full: Trash2,
  device_offline: WifiOff,
  sensor_error: TriangleAlert,
}

export const SMS_META: Record<
  SmsStatus,
  { tone: BadgeTone; label: string; title?: string; icon: ComponentType<{ className?: string }> }
> = {
  sent: {
    tone: 'ok',
    label: 'SMS sent',
    icon: CheckCircle2,
    title: 'The machine reported that the SMS was delivered to the GSM network.',
  },
  failed: {
    tone: 'danger',
    label: 'SMS failed',
    icon: XCircle,
    title: 'The machine reported that the SMS could not be sent.',
  },
  pending: {
    tone: 'info',
    label: 'SMS pending',
    icon: Clock3,
    title: 'The SMS result has not arrived yet. It can arrive later through the store-and-forward queue.',
  },
  not_applicable: {
    tone: 'neutral',
    label: 'SMS N/A',
    icon: MinusCircle,
    title: 'A device that cannot be reached cannot send an SMS either. Server-side offline alerts are never sent by SMS.',
  },
}

export const SEVERITY_LABEL: Record<Severity, string> = {
  info: 'Info',
  warning: 'Warning',
  critical: 'Critical',
}

export function severityTone(severity: Severity): BadgeTone {
  if (severity === 'critical') return 'danger'
  if (severity === 'warning') return 'warn'
  return 'info'
}

export function alertStatusTone(
  status: 'open' | 'acknowledged' | 'resolved',
  severity: Severity,
): BadgeTone {
  if (status === 'resolved') return 'neutral'
  if (status === 'acknowledged') return 'info'
  return severity === 'critical' ? 'danger' : 'warn'
}

export function severityCircle(severity: Severity): string {
  if (severity === 'critical') return 'bg-danger-bg text-danger'
  if (severity === 'warning') return 'bg-warn-bg text-warn'
  return 'bg-info-bg text-info'
}
