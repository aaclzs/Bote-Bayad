import { endOfDay, format, startOfDay, startOfWeek } from 'date-fns'
import { formatInTimeZone, fromZonedTime, toZonedTime } from 'date-fns-tz'

import { env } from './env'


export const APP_TIMEZONE = env.timezone

export function toDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value)
}

export function isValidDate(value: unknown): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime())
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const date = toDate(value)
  if (!isValidDate(date)) return '—'
  return formatInTimeZone(date, APP_TIMEZONE, 'MMM d, yyyy, h:mm a')
}

export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const date = toDate(value)
  if (!isValidDate(date)) return '—'
  return formatInTimeZone(date, APP_TIMEZONE, 'h:mm a')
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const date = toDate(value)
  if (!isValidDate(date)) return '—'
  return formatInTimeZone(date, APP_TIMEZONE, 'MMM d, yyyy')
}

export function toIsoUtc(value: string | Date): string {
  return toDate(value).toISOString()
}

export function formatLongDate(value: string | Date = new Date()): string {
  return formatInTimeZone(toDate(value), APP_TIMEZONE, 'EEEE, MMMM d, yyyy')
}

export function formatClockLine(value: number | Date = new Date()): string {
  return formatInTimeZone(toDate(value), APP_TIMEZONE, 'EEEE, MMMM d, yyyy · h:mm:ss a')
}

export function startOfLocalDay(value: string | Date = new Date()): Date {
  const zoned = toZonedTime(toDate(value), APP_TIMEZONE)
  return fromZonedTime(startOfDay(zoned), APP_TIMEZONE)
}

export function startOfLocalWeek(value: string | Date = new Date()): Date {
  const zoned = toZonedTime(toDate(value), APP_TIMEZONE)
  return fromZonedTime(startOfWeek(zoned, { weekStartsOn: 1 }), APP_TIMEZONE)
}

export function endOfLocalDay(value: string | Date = new Date()): Date {
  const zoned = toZonedTime(toDate(value), APP_TIMEZONE)
  return fromZonedTime(endOfDay(zoned), APP_TIMEZONE)
}

export function localDayKey(value: string | Date): string {
  return formatInTimeZone(toDate(value), APP_TIMEZONE, 'yyyy-MM-dd')
}

export function formatRelative(value: string | Date, now: Date = new Date()): string {
  const date = toDate(value)
  if (!isValidDate(date)) return '—'

  const nowMs = now.getTime()
  const diffMs = nowMs - date.getTime()
  if (diffMs < 0) return diffMs > -60_000 ? 'just now' : 'in the future'
  if (diffMs < 60_000) return 'just now'

  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 60) return `${minutes} min ago`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`

  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} d ago`

  const weeks = Math.floor(days / 7)
  if (weeks < 5) return `${weeks} wk ago`

  return formatDate(date)
}

export function formatRelativeLong(value: string | Date, now: Date = new Date()): string {
  const date = toDate(value)
  if (!isValidDate(date)) return '—'

  const diffMs = now.getTime() - date.getTime()
  if (diffMs < 0) return diffMs > -60_000 ? 'just now' : 'in the future'
  if (diffMs < 60_000) return 'just now'

  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 60) return `${minutes} min ago`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`

  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`

  const weeks = Math.floor(days / 7)
  if (days < 30) return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`

  const months = Math.floor(days / 30)
  if (months < 12) return `${months} ${months === 1 ? 'month' : 'months'} ago`

  const years = Math.floor(days / 365)
  return `${years} ${years === 1 ? 'year' : 'years'} ago`
}

export function formatLocalForExport(value: string | Date | null | undefined): string {
  if (!value) return ''
  const date = toDate(value)
  if (!isValidDate(date)) return ''
  return `${formatInTimeZone(date, APP_TIMEZONE, "MMM d, yyyy, h:mm a")} (${APP_TIMEZONE})`
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—'
  const total = Math.max(0, Math.round(seconds))
  if (total < 60) return `${total} s`
  const minutes = Math.floor(total / 60)
  if (minutes < 60) return `${minutes} m`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours < 24) return rest === 0 ? `${hours} h` : `${hours} h ${rest} m`
  const days = Math.floor(hours / 24)
  const restHours = hours % 24
  return restHours === 0 ? `${days} d` : `${days} d ${restHours} h`
}

export { format }
