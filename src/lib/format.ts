
const numberFormat = new Intl.NumberFormat('en-PH')

export function formatNumber(value: number | null | undefined, fractionDigits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('en-PH', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value)
}

export function formatInteger(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return numberFormat.format(Math.round(value))
}

export function formatPercent(value: number | null | undefined, fractionDigits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value.toFixed(fractionDigits)}%`
}

export function formatRatio(value: number | null | undefined, fractionDigits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${(value * 100).toFixed(fractionDigits)}%`
}

export function formatMl(value: number | null | undefined): { ml: string; l: string } {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return { ml: '—', l: '—' }
  }
  return {
    ml: `${formatNumber(value, 0)} mL`,
    l: `${(value / 1000).toFixed(2)} L`,
  }
}

export function formatSignedNumber(value: number | null | undefined, fractionDigits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${formatNumber(value, fractionDigits)}`
}

export function formatMs(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${formatNumber(value, 0)} ms`
}

export const LABELS = {
  phase: { lab: 'Lab', pilot: 'Pilot' },
  validationResult: { accepted: 'Accepted', rejected: 'Rejected' },
  rejectReason: {
    non_pet: 'Non-PET',
    liquid_inside: 'Liquid inside',
    other: 'Other',
  },
  finalStatus: {
    in_progress: 'In progress',
    rejected: 'Rejected',
    completed: 'Completed',
    cancelled_user: 'Cancelled by user',
    cancelled_timeout: 'Cancelled (timeout)',
    cancelled_other: 'Cancelled (other)',
    dispense_error: 'Dispense error',
  },
  temperature: { room: 'Room', cold: 'Cold' },
  binStatus: { ok: 'OK', full: 'Full', unknown: 'Unknown' },
  jugStatus: { ok: 'OK', low: 'Low', empty: 'Empty', unknown: 'Unknown' },
  smsStatus: {
    pending: 'Pending',
    sent: 'Sent',
    failed: 'Failed',
    not_applicable: 'N/A',
  },
  alertType: {
    jug_low: 'Jug low',
    jug_empty: 'Jug empty',
    bin_full: 'Bin full',
    device_offline: 'Device offline',
    sensor_error: 'Sensor error',
  },
  severity: { info: 'Info', warning: 'Warning', critical: 'Critical' },
  alertStatus: { open: 'Open', acknowledged: 'Acknowledged', resolved: 'Resolved' },
  resolvedBy: {
    maintenance_event: 'Maintenance event',
    heartbeat: 'Heartbeat received',
    level_recovered: 'Level recovered',
    manual: 'Manual',
  },
  eventType: {
    boot: 'Boot',
    heartbeat: 'Heartbeat',
    level_reading: 'Level reading',
    bottle_validation: 'Bottle validation',
    credit_cancelled: 'Credit cancelled',
    temperature_selected: 'Temperature selected',
    dispense_completed: 'Dispense completed',
    dispense_error: 'Dispense error',
    alert: 'Alert',
    sms_result: 'SMS result',
    maintenance: 'Maintenance',
    sensor_error: 'Sensor error',
  },
} as const

export function labelFor<T extends keyof typeof LABELS>(
  group: T,
  value: string | null | undefined,
): string {
  if (!value) return '—'
  const map = LABELS[group] as Record<string, string>
  return map[value] ?? value
}
