import type { CsvColumn } from '@/lib/csv'
import { labelFor } from '@/lib/format'
import { formatLocalForExport, toIsoUtc } from '@/lib/time'

import type { Alert, AlertType, MockDb, SmsStatus } from './types'

export type AlertDisplayStatus = 'open' | 'acknowledged' | 'resolved'

export interface AlertFilters {
  fromMs: number
  toMs: number
  tab: 'open' | 'all'
  type: AlertType | 'all'
  status: AlertDisplayStatus | 'all'
  smsStatus: SmsStatus | 'all'
}

export function alertDisplayStatus(alert: Alert): AlertDisplayStatus {
  if (alert.resolvedAt) return 'resolved'
  if (alert.acknowledgedAt) return 'acknowledged'
  return 'open'
}

export function selectAlerts(db: MockDb, deviceId: string, filters: AlertFilters): Alert[] {
  return db.alerts
    .filter((alert) => {
      if (alert.deviceId !== deviceId) return false
      const at = Date.parse(alert.occurredAt)
      if (Number.isNaN(at) || at < filters.fromMs || at > filters.toMs) return false
      const status = alertDisplayStatus(alert)
      if (filters.tab === 'open' && status !== 'open') return false
      if (filters.type !== 'all' && alert.type !== filters.type) return false
      if (filters.status !== 'all' && status !== filters.status) return false
      if (filters.smsStatus !== 'all' && alert.smsStatus !== filters.smsStatus) return false
      return true
    })
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
}

export interface SmsStats {
  sent: number
  failed: number
  pending: number
  notApplicable: number
  applicable: number
  delivered: number
  sentRate: number | null
}

export function smsStats(alerts: readonly Alert[]): SmsStats {
  let sent = 0
  let failed = 0
  let pending = 0
  let notApplicable = 0

  for (const alert of alerts) {
    if (alert.smsStatus === 'sent') sent += 1
    else if (alert.smsStatus === 'failed') failed += 1
    else if (alert.smsStatus === 'pending') pending += 1
    else notApplicable += 1
  }

  const delivered = sent + failed
  return {
    sent,
    failed,
    pending,
    notApplicable,
    applicable: delivered + pending,
    delivered,
    sentRate: delivered === 0 ? null : (sent / delivered) * 100,
  }
}

export interface AlertCounters {
  open: number
  acknowledged: number
  resolved: number
  total: number
  sms: SmsStats
}

export function alertCounters(
  db: MockDb,
  deviceId: string,
  fromMs: number,
  toMs: number,
): AlertCounters {
  const alerts = db.alerts.filter((alert) => {
    if (alert.deviceId !== deviceId) return false
    const at = Date.parse(alert.occurredAt)
    return !Number.isNaN(at) && at >= fromMs && at <= toMs
  })

  let open = 0
  let acknowledged = 0
  let resolved = 0

  for (const alert of alerts) {
    const status = alertDisplayStatus(alert)
    if (status === 'resolved') resolved += 1
    else {
      open += 1
      if (status === 'acknowledged') acknowledged += 1
    }
  }

  return {
    open,
    acknowledged,
    resolved,
    total: alerts.length,
    sms: smsStats(alerts),
  }
}

function timestamp(value: string | null | undefined): string {
  return value ? toIsoUtc(value) : ''
}

export const ALERT_CSV_COLUMNS: CsvColumn<Alert>[] = [
  { header: 'Occurred at (UTC)', value: (alert) => timestamp(alert.occurredAt) },
  { header: 'Occurred at (Asia/Manila)', value: (alert) => formatLocalForExport(alert.occurredAt) },
  { header: 'Type', value: (alert) => labelFor('alertType', alert.type) },
  { header: 'Severity', value: (alert) => labelFor('severity', alert.severity) },
  { header: 'Message', value: (alert) => alert.message },
  { header: 'SMS status', value: (alert) => labelFor('smsStatus', alert.smsStatus) },
  { header: 'SMS sent at (UTC)', value: (alert) => timestamp(alert.smsSentAt) },
  { header: 'SMS sent at (Asia/Manila)', value: (alert) => formatLocalForExport(alert.smsSentAt) },
  { header: 'Status', value: (alert) => labelFor('alertStatus', alertDisplayStatus(alert)) },
  { header: 'Acknowledged at (UTC)', value: (alert) => timestamp(alert.acknowledgedAt) },
  { header: 'Acknowledged at (Asia/Manila)', value: (alert) => formatLocalForExport(alert.acknowledgedAt) },
  { header: 'Acknowledged by', value: (alert) => alert.acknowledgedBy },
  { header: 'Acknowledgment note', value: (alert) => alert.ackNote },
  { header: 'Resolved at (UTC)', value: (alert) => timestamp(alert.resolvedAt) },
  { header: 'Resolved at (Asia/Manila)', value: (alert) => formatLocalForExport(alert.resolvedAt) },
  { header: 'Resolved by', value: (alert) => labelFor('resolvedBy', alert.resolvedBy) },
  { header: 'Alert UID', value: (alert) => alert.alertUid },
  { header: 'Details', value: (alert) => (alert.details ? JSON.stringify(alert.details) : null) },
]
