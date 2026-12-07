import type { CsvColumn } from '@/lib/csv'
import { labelFor } from '@/lib/format'
import { formatLocalForExport, toIsoUtc } from '@/lib/time'

import type {
  EventType,
  FinalStatus,
  MockDb,
  Phase,
  RejectReason,
  Temperature,
  Transaction,
  ValidationResult,
} from './types'

const INCOMPLETE_AFTER_MS = 10 * 60_000
const CLOCK_SKEW_MS = 5 * 60_000

export type TransactionDisplayStatus = FinalStatus | 'incomplete'

export interface TransactionFilters {
  fromMs: number
  toMs: number
  phase: Phase | 'all'
  result: ValidationResult | 'all'
  rejectReason: RejectReason | 'all'
  temperature: Temperature | 'all'
  finalStatus: FinalStatus | 'all'
}

export function selectTransactions(
  db: MockDb,
  deviceId: string,
  filters: TransactionFilters,
): Transaction[] {
  return db.transactions
    .filter((txn) => {
      if (txn.deviceId !== deviceId) return false
      const at = Date.parse(txn.startedAt)
      if (Number.isNaN(at) || at < filters.fromMs || at > filters.toMs) return false
      if (filters.phase !== 'all' && txn.phase !== filters.phase) return false
      if (filters.result !== 'all' && txn.validationResult !== filters.result) return false
      if (filters.rejectReason !== 'all' && txn.rejectReason !== filters.rejectReason) return false
      if (filters.temperature !== 'all' && txn.temperature !== filters.temperature) return false
      if (filters.finalStatus !== 'all' && txn.finalStatus !== filters.finalStatus) return false
      return true
    })
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

export function transactionDisplayStatus(
  txn: Transaction,
  nowMs: number,
): TransactionDisplayStatus {
  if (txn.finalStatus !== 'in_progress') return txn.finalStatus
  const started = Date.parse(txn.startedAt)
  if (!Number.isNaN(started) && nowMs - started > INCOMPLETE_AFTER_MS) return 'incomplete'
  return txn.finalStatus
}

export function displayStatusLabel(status: TransactionDisplayStatus): string {
  return status === 'incomplete' ? 'Incomplete' : labelFor('finalStatus', status)
}

export function isClockSkew(txn: Transaction, nowMs: number): boolean {
  const started = Date.parse(txn.startedAt)
  if (!Number.isNaN(started) && started > nowMs + CLOCK_SKEW_MS) return true
  if (!txn.completedAt) return false
  const completed = Date.parse(txn.completedAt)
  return !Number.isNaN(completed) && completed > nowMs + CLOCK_SKEW_MS
}

export interface TimelineStep {
  key: string
  type: string
  label: string
  summary: string | null
  at: string | null
  pending: boolean
}

const VALIDATION_SEQUENCE: EventType[] = [
  'bottle_validation',
  'temperature_selected',
  'dispense_completed',
]

function numberValue(payload: Record<string, unknown>, key: string): number | null {
  const value = payload[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function textValue(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

function eventSummary(type: string, payload: Record<string, unknown>): string | null {
  if (type === 'bottle_validation') {
    const result = textValue(payload, 'result')
    const reason = textValue(payload, 'reject_reason')
    const confidence = numberValue(payload, 'detection_confidence')
    const latency = numberValue(payload, 'validation_latency_ms')
    const parts = [result ? labelFor('validationResult', result) : 'Validation']
    if (reason) parts.push(labelFor('rejectReason', reason))
    if (confidence !== null) parts.push(`${(confidence * 100).toFixed(1)}% confidence`)
    if (latency !== null) parts.push(`${latency} ms`)
    return parts.join(' · ')
  }
  if (type === 'temperature_selected') {
    const temperature = textValue(payload, 'temperature')
    return temperature ? labelFor('temperature', temperature) : null
  }
  if (type === 'dispense_completed') {
    const ml = numberValue(payload, 'dispensed_ml')
    const duration = numberValue(payload, 'duration_ms')
    const parts: string[] = []
    if (ml !== null) parts.push(`${ml.toFixed(1)} mL`)
    if (duration !== null) parts.push(`${duration} ms`)
    return parts.length ? parts.join(' in ') : null
  }
  if (type === 'dispense_error') {
    const code = textValue(payload, 'error_code')
    return code ? `Error code ${code}` : null
  }
  if (type === 'credit_cancelled') {
    const cause = textValue(payload, 'cause')
    return cause ? `Cause: ${cause.replaceAll('_', ' ')}` : null
  }
  if (type === 'alert') {
    const alertType = textValue(payload, 'alert_type')
    const severity = textValue(payload, 'severity')
    return [alertType ? labelFor('alertType', alertType) : 'Alert', severity].filter(Boolean).join(' · ')
  }
  if (type === 'sms_result') {
    const status = textValue(payload, 'sms_status')
    return status ? labelFor('smsStatus', status) : null
  }
  if (type === 'maintenance') {
    const kind = textValue(payload, 'kind')
    return kind ? kind.replaceAll('_', ' ') : null
  }
  if (type === 'sensor_error') {
    const sensor = textValue(payload, 'sensor')
    const code = textValue(payload, 'code')
    return [sensor, code].filter(Boolean).join(' · ') || null
  }
  if (type === 'level_reading') {
    const bin = numberValue(payload, 'bin_level_pct')
    const jug = numberValue(payload, 'jug_level_pct')
    return [bin === null ? null : `Bin ${bin}%`, jug === null ? null : `Jug ${jug}%`]
      .filter(Boolean)
      .join(' · ')
  }
  if (type === 'heartbeat') {
    const state = textValue(payload, 'machine_state')
    return state ? state.replaceAll('_', ' ') : null
  }
  if (type === 'boot') {
    return textValue(payload, 'firmware_version')
  }
  return null
}

export function transactionTimeline(
  db: MockDb,
  deviceId: string,
  txn: Transaction,
): TimelineStep[] {
  const events = db.events
    .filter((event) => event.deviceId === deviceId && event.txnId === txn.txnId)
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id - b.id)

  const steps: TimelineStep[] = events.map((event) => ({
    key: event.eventUid,
    type: event.type,
    label: labelFor('eventType', event.type),
    summary: eventSummary(event.type, event.payload),
    at: event.occurredAt,
    pending: false,
  }))

  if (txn.validationResult !== 'accepted') return steps

  const present = new Set(events.map((event) => event.type))
  const expected: EventType[] = [...VALIDATION_SEQUENCE]
  if (txn.finalStatus === 'dispense_error') expected.push('dispense_error')
  if (txn.finalStatus.startsWith('cancelled')) expected.push('credit_cancelled')

  for (const type of expected) {
    if (present.has(type)) continue
    steps.push({
      key: `pending-${type}`,
      type,
      label: labelFor('eventType', type),
      summary: 'Not received',
      at: null,
      pending: true,
    })
  }

  return steps
}

function timestamp(value: string | null | undefined): string {
  return value ? toIsoUtc(value) : ''
}

export const TRANSACTION_CSV_COLUMNS: CsvColumn<Transaction>[] = [
  { header: 'Started at (UTC)', value: (txn) => timestamp(txn.startedAt) },
  { header: 'Started at (Asia/Manila)', value: (txn) => formatLocalForExport(txn.startedAt) },
  { header: 'Transaction ID', value: (txn) => txn.txnId },
  { header: 'Result', value: (txn) => labelFor('validationResult', txn.validationResult) },
  { header: 'Reject reason', value: (txn) => labelFor('rejectReason', txn.rejectReason) },
  { header: 'Detection class', value: (txn) => txn.detectionClass },
  { header: 'Confidence', value: (txn) => txn.detectionConfidence },
  { header: 'Weight (g)', value: (txn) => txn.weightG },
  { header: 'Temperature', value: (txn) => labelFor('temperature', txn.temperature) },
  { header: 'Credit (mL)', value: (txn) => txn.creditMl },
  { header: 'Dispensed (mL)', value: (txn) => txn.dispensedMl },
  { header: 'Validation latency (ms)', value: (txn) => txn.validationLatencyMs },
  { header: 'Final status', value: (txn) => labelFor('finalStatus', txn.finalStatus) },
  { header: 'Phase', value: (txn) => labelFor('phase', txn.phase) },
  { header: 'Completed at (UTC)', value: (txn) => timestamp(txn.completedAt) },
  { header: 'Completed at (Asia/Manila)', value: (txn) => formatLocalForExport(txn.completedAt) },
  { header: 'Expected outcome', value: (txn) => txn.expectedOutcome },
  { header: 'Measured (mL)', value: (txn) => txn.measuredMl },
  { header: 'Lab note', value: (txn) => txn.labNote },
  { header: 'Labelled at (UTC)', value: (txn) => timestamp(txn.labelledAt) },
]
