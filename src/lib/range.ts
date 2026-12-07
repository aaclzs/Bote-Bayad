import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'

import { APP_TIMEZONE, startOfLocalDay } from './time'

export type RangePreset = 'today' | '7d' | '30d' | '24h' | 'custom'

export interface RangeOption {
  value: RangePreset
  label: string
}

export const RANGE_OPTIONS: readonly RangeOption[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'custom', label: 'Custom' },
]

export const HEALTH_RANGE_OPTIONS: readonly RangeOption[] = [
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'custom', label: 'Custom' },
]

const DAY_MS = 86_400_000

export interface ResolvedRange {
  preset: RangePreset
  fromMs: number
  toMs: number
  fromIso: string
  toIso: string
  fromDate: string
  toDate: string
  label: string
}

function parseDateOnly(value: string | null): string | null {
  if (!value) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const parsed = fromZonedTime(`${value}T00:00:00`, APP_TIMEZONE)
  if (Number.isNaN(parsed.getTime())) return null
  return value
}

function dateOnly(ms: number): string {
  return formatInTimeZone(new Date(ms), APP_TIMEZONE, 'yyyy-MM-dd')
}

function shortDate(ms: number): string {
  return formatInTimeZone(new Date(ms), APP_TIMEZONE, 'MMM d, yyyy')
}

function rangeLabel(fromMs: number, toMs: number): string {
  const from = shortDate(fromMs)
  const to = shortDate(toMs)
  return from === to ? from : `${from} – ${to}`
}

export function resolveRange(
  params: URLSearchParams,
  nowMs: number,
  options: readonly RangeOption[] = RANGE_OPTIONS,
  fallback: RangePreset = '7d',
): ResolvedRange {
  const requested = params.get('range') as RangePreset | null
  const preset = options.some((option) => option.value === requested)
    ? (requested as RangePreset)
    : fallback

  if (preset === 'custom') {
    const rawFrom = parseDateOnly(params.get('from'))
    const rawTo = parseDateOnly(params.get('to'))

    if (!rawFrom && !rawTo) {
      const fallbackParams = new URLSearchParams(params)
      fallbackParams.set('range', '7d')
      const fallbackRange = resolveRange(fallbackParams, nowMs, options, '7d')
      return { ...fallbackRange, preset: 'custom' }
    }

    const fromDate = rawFrom ?? rawTo ?? dateOnly(nowMs)
    const toDate = rawTo ?? dateOnly(nowMs)
    const fromMs = fromZonedTime(`${fromDate}T00:00:00`, APP_TIMEZONE).getTime()
    const toMs = fromZonedTime(`${toDate}T23:59:59.999`, APP_TIMEZONE).getTime()
    const [start, end] = fromMs <= toMs ? [fromMs, toMs] : [toMs, fromMs]
    return {
      preset,
      fromMs: start,
      toMs: end,
      fromIso: new Date(start).toISOString(),
      toIso: new Date(end).toISOString(),
      fromDate: dateOnly(start),
      toDate: dateOnly(end),
      label: rangeLabel(start, end),
    }
  }

  const todayStart = startOfLocalDay(new Date(nowMs)).getTime()
  let fromMs = todayStart
  let toMs = nowMs

  if (preset === '7d') fromMs = todayStart - 6 * DAY_MS
  if (preset === '30d') fromMs = todayStart - 29 * DAY_MS
  if (preset === '24h') fromMs = nowMs - DAY_MS

  return {
    preset,
    fromMs,
    toMs,
    fromIso: new Date(fromMs).toISOString(),
    toIso: new Date(toMs).toISOString(),
    fromDate: dateOnly(fromMs),
    toDate: dateOnly(toMs),
    label: rangeLabel(fromMs, toMs),
  }
}

export function readEnum<T extends string>(
  params: URLSearchParams,
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = params.get(key) as T | null
  return value && allowed.includes(value) ? value : fallback
}

export function readPageSize(params: URLSearchParams, fallback = 25): number {
  const value = Number(params.get('pageSize'))
  return [25, 50, 100].includes(value) ? value : fallback
}

export function readPage(params: URLSearchParams): number {
  const value = Number(params.get('page'))
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1
}

export function withParams(
  params: URLSearchParams,
  patch: Record<string, string | null>,
): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === '') next.delete(key)
    else next.set(key, value)
  }
  return next
}
