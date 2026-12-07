import { formatInTimeZone } from 'date-fns-tz'

import { labelFor } from '@/lib/format'
import { countBins, maxOf, mean, quantile, round, type NumberBin } from '@/lib/math'
import { APP_TIMEZONE } from '@/lib/time'

import { manilaStartOfDay } from './queries'
import type { MockDb, Phase, RejectReason, Transaction } from './types'

const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

export interface AnalyticsFilters {
  fromMs: number
  toMs: number
  phase: Phase | 'all'
}

export interface DailyPoint {
  day: string
  dayStart: string
  label: string
  txCount: number
  accepted: number
  rejected: number
  rejNonPet: number
  rejLiquid: number
  rejOther: number
  dispensedMl: number
  room: number
  cold: number
}

export interface TrendPoint {
  bucketStart: string
  label: string
  accepted: number
  rejected: number
  total: number
}

export interface HourPoint {
  hour: number
  label: string
  count: number
  top: boolean
}

export interface RejectionPoint {
  reason: RejectReason
  label: string
  count: number
  share: number | null
}

export interface TemperatureStats {
  room: number
  cold: number
  total: number
  roomShare: number | null
  coldShare: number | null
}

export interface WaterPoint {
  day: string
  label: string
  dispensedMl: number
  cumulativeMl: number
}

export interface LatencyStats {
  avg: number | null
  p50: number | null
  p95: number | null
  max: number | null
  n: number
}

export interface LatencyBucket extends LatencyStats {
  bucketStart: string
  label: string
}

export interface HistogramPoint {
  label: string
  count: number
}

export interface ConfidencePoint {
  label: string
  accepted: number
  rejected: number
  total: number
}

export interface AnalyticsSummary {
  txCount: number
  accepted: number
  rejected: number
  completed: number
  attempted: number
  acceptanceRate: number | null
  rejectionRate: number | null
  dispensedMl: number
  room: number
  cold: number
  latency: LatencyStats
}

export interface AnalyticsResult {
  summary: AnalyticsSummary
  daily: DailyPoint[]
  trendDaily: TrendPoint[]
  trendHourly: TrendPoint[]
  hourly: HourPoint[]
  rejections: RejectionPoint[]
  temperature: TemperatureStats
  water: WaterPoint[]
  latencySeries: LatencyBucket[]
  latencyHistogram: HistogramPoint[]
  confidence: ConfidencePoint[]
}

function dayKey(ms: number): string {
  return formatInTimeZone(new Date(ms), APP_TIMEZONE, 'yyyy-MM-dd')
}

function dayLabel(ms: number): string {
  return formatInTimeZone(new Date(ms), APP_TIMEZONE, 'MMM d')
}

function hourLabel(hour: number): string {
  if (hour === 0) return '12 AM'
  if (hour === 12) return '12 PM'
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`
}

function manilaHour(ms: number): number {
  return Number(formatInTimeZone(new Date(ms), APP_TIMEZONE, 'H'))
}

function latencyStats(values: readonly number[]): LatencyStats {
  return {
    avg: mean(values),
    p50: quantile(values, 0.5),
    p95: quantile(values, 0.95),
    max: maxOf(values),
    n: values.length,
  }
}

function emptySummary(): AnalyticsSummary {
  return {
    txCount: 0,
    accepted: 0,
    rejected: 0,
    completed: 0,
    attempted: 0,
    acceptanceRate: null,
    rejectionRate: null,
    dispensedMl: 0,
    room: 0,
    cold: 0,
    latency: latencyStats([]),
  }
}

const LATENCY_BINS: readonly NumberBin[] = [
  { label: '< 600 ms', min: null, max: 600 },
  { label: '600–799 ms', min: 600, max: 800 },
  { label: '800–999 ms', min: 800, max: 1_000 },
  { label: '1,000–1,199 ms', min: 1_000, max: 1_200 },
  { label: '1,200–1,499 ms', min: 1_200, max: 1_500 },
  { label: '≥ 1,500 ms', min: 1_500, max: null },
]

function histogram(values: readonly number[], bins: readonly NumberBin[]): HistogramPoint[] {
  const counts = countBins(values, bins)
  return bins.map((bin, index) => ({ label: bin.label, count: counts[index] }))
}

function confidenceHistogram(rows: readonly Transaction[]): ConfidencePoint[] {
  const bins = Array.from({ length: 10 }, (_, index) => ({
    label: `${(index / 10).toFixed(1)}–${((index + 1) / 10).toFixed(1)}`,
    accepted: 0,
    rejected: 0,
    total: 0,
  }))

  for (const txn of rows) {
    if (txn.detectionConfidence === null) continue
    const index = Math.min(9, Math.max(0, Math.floor(txn.detectionConfidence * 10)))
    const bin = bins[index]
    if (txn.validationResult === 'accepted') bin.accepted += 1
    else if (txn.validationResult === 'rejected') bin.rejected += 1
    bin.total += 1
  }

  return bins
}

function buildDaily(transactions: readonly Transaction[], fromMs: number, toMs: number): DailyPoint[] {
  const first = manilaStartOfDay(fromMs)
  const points: DailyPoint[] = []

  for (let start = first; start <= toMs; start += DAY_MS) {
    points.push({
      day: dayKey(start),
      dayStart: new Date(start).toISOString(),
      label: dayLabel(start),
      txCount: 0,
      accepted: 0,
      rejected: 0,
      rejNonPet: 0,
      rejLiquid: 0,
      rejOther: 0,
      dispensedMl: 0,
      room: 0,
      cold: 0,
    })
  }

  for (const txn of transactions) {
    const at = Date.parse(txn.startedAt)
    const index = Math.floor((manilaStartOfDay(at) - first) / DAY_MS)
    const point = points[index]
    if (!point) continue
    point.txCount += 1
    if (txn.validationResult === 'accepted') point.accepted += 1
    if (txn.validationResult === 'rejected') point.rejected += 1
    if (txn.rejectReason === 'non_pet') point.rejNonPet += 1
    if (txn.rejectReason === 'liquid_inside') point.rejLiquid += 1
    if (txn.rejectReason === 'other') point.rejOther += 1
    if (txn.finalStatus === 'completed') point.dispensedMl += txn.dispensedMl ?? 0
    if (txn.temperature === 'room') point.room += 1
    if (txn.temperature === 'cold') point.cold += 1
  }

  return points
}

function buildHourly(transactions: readonly Transaction[]): HourPoint[] {
  const counts = Array.from({ length: 24 }, () => 0)
  for (const txn of transactions) {
    counts[manilaHour(Date.parse(txn.startedAt))] += 1
  }

  const ranked = counts
    .map((count, hour) => ({ hour, count }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.hour - b.hour)
    .slice(0, 3)
  const topHours = new Set(ranked.map((entry) => entry.hour))

  return counts.map((count, hour) => ({
    hour,
    label: hourLabel(hour),
    count,
    top: topHours.has(hour),
  }))
}

function buildTrend(
  transactions: readonly Transaction[],
  fromMs: number,
  toMs: number,
  bucketMs: number,
  labelForBucket: (start: number) => string,
): TrendPoint[] {
  const first = Math.floor(fromMs / bucketMs) * bucketMs
  const points: TrendPoint[] = []

  for (let start = first; start <= toMs; start += bucketMs) {
    points.push({
      bucketStart: new Date(start).toISOString(),
      label: labelForBucket(start),
      accepted: 0,
      rejected: 0,
      total: 0,
    })
  }

  for (const txn of transactions) {
    const at = Date.parse(txn.startedAt)
    const index = Math.floor((at - first) / bucketMs)
    const point = points[index]
    if (!point) continue
    point.total += 1
    if (txn.validationResult === 'accepted') point.accepted += 1
    if (txn.validationResult === 'rejected') point.rejected += 1
  }

  return points
}

function buildLatencySeries(
  transactions: readonly Transaction[],
  fromMs: number,
  toMs: number,
): { series: LatencyBucket[]; bucketMs: number } {
  const bucketMs = toMs - fromMs <= 2 * DAY_MS ? HOUR_MS : DAY_MS
  const first = bucketMs === DAY_MS ? manilaStartOfDay(fromMs) : Math.floor(fromMs / bucketMs) * bucketMs
  const values = new Map<number, number[]>()

  for (const txn of transactions) {
    if (txn.validationLatencyMs === null) continue
    const at = Date.parse(txn.startedAt)
    const index = Math.floor((at - first) / bucketMs)
    const key = first + index * bucketMs
    const bucket = values.get(key)
    if (bucket) bucket.push(txn.validationLatencyMs)
    else values.set(key, [txn.validationLatencyMs])
  }

  const series: LatencyBucket[] = []
  for (let start = first; start <= toMs; start += bucketMs) {
    const bucketValues = values.get(start) ?? []
    series.push({
      bucketStart: new Date(start).toISOString(),
      label:
        bucketMs === DAY_MS
          ? dayLabel(start)
          : formatInTimeZone(new Date(start), APP_TIMEZONE, 'MMM d, h a'),
      ...latencyStats(bucketValues),
    })
  }

  return { series, bucketMs }
}

export function buildAnalytics(
  db: MockDb,
  deviceId: string,
  filters: AnalyticsFilters,
): AnalyticsResult {
  const transactions = db.transactions
    .filter((txn) => {
      if (txn.deviceId !== deviceId) return false
      const at = Date.parse(txn.startedAt)
      if (Number.isNaN(at) || at < filters.fromMs || at > filters.toMs) return false
      return filters.phase === 'all' || txn.phase === filters.phase
    })
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))

  if (transactions.length === 0) {
    const emptyDaily = buildDaily([], filters.fromMs, filters.toMs)
    return {
      summary: emptySummary(),
      daily: emptyDaily,
      trendDaily: emptyDaily.map((point) => ({
        bucketStart: point.dayStart,
        label: point.label,
        accepted: 0,
        rejected: 0,
        total: 0,
      })),
      trendHourly: buildTrend([], filters.fromMs, filters.toMs, HOUR_MS, (start) =>
        formatInTimeZone(new Date(start), APP_TIMEZONE, 'MMM d, h a'),
      ),
      hourly: buildHourly([]),
      rejections: (['non_pet', 'liquid_inside', 'other'] as const).map((reason) => ({
        reason,
        label: labelFor('rejectReason', reason),
        count: 0,
        share: null,
      })),
      temperature: { room: 0, cold: 0, total: 0, roomShare: null, coldShare: null },
      water: buildDaily([], filters.fromMs, filters.toMs).map((point) => ({
        day: point.day,
        label: point.label,
        dispensedMl: 0,
        cumulativeMl: 0,
      })),
      latencySeries: buildLatencySeries([], filters.fromMs, filters.toMs).series,
      latencyHistogram: histogram([], LATENCY_BINS),
      confidence: confidenceHistogram([]),
    }
  }

  const accepted = transactions.filter((txn) => txn.validationResult === 'accepted').length
  const rejected = transactions.filter((txn) => txn.validationResult === 'rejected').length
  const completed = transactions.filter((txn) => txn.finalStatus === 'completed')
  const attempted = accepted + rejected
  const dispensedMl = completed.reduce((sum, txn) => sum + (txn.dispensedMl ?? 0), 0)
  const latencyValues = transactions
    .map((txn) => txn.validationLatencyMs)
    .filter((value): value is number => value !== null)

  const room = transactions.filter((txn) => txn.temperature === 'room').length
  const cold = transactions.filter((txn) => txn.temperature === 'cold').length
  const temperatureTotal = room + cold

  const rejectedTotal = transactions.filter((txn) => txn.validationResult === 'rejected').length
  const rejections = (['non_pet', 'liquid_inside', 'other'] as const).map((reason) => {
    const count = transactions.filter((txn) => txn.rejectReason === reason).length
    return {
      reason,
      label: labelFor('rejectReason', reason),
      count,
      share: rejectedTotal === 0 ? null : (count / rejectedTotal) * 100,
    }
  })

  const daily = buildDaily(transactions, filters.fromMs, filters.toMs)
  let cumulative = 0
  const water = daily.map((point) => {
    cumulative += point.dispensedMl
    return {
      day: point.day,
      label: point.label,
      dispensedMl: round(point.dispensedMl, 1),
      cumulativeMl: round(cumulative, 1),
    }
  })

  return {
    summary: {
      txCount: transactions.length,
      accepted,
      rejected,
      completed: completed.length,
      attempted,
      acceptanceRate: attempted === 0 ? null : (accepted / attempted) * 100,
      rejectionRate: attempted === 0 ? null : (rejected / attempted) * 100,
      dispensedMl,
      room,
      cold,
      latency: latencyStats(latencyValues),
    },
    daily,
    trendDaily: daily.map((point) => ({
      bucketStart: point.dayStart,
      label: point.label,
      accepted: point.accepted,
      rejected: point.rejected,
      total: point.txCount,
    })),
    trendHourly: buildTrend(transactions, filters.fromMs, filters.toMs, HOUR_MS, (start) =>
      formatInTimeZone(new Date(start), APP_TIMEZONE, 'MMM d, h a'),
    ),
    hourly: buildHourly(transactions),
    rejections,
    temperature: {
      room,
      cold,
      total: temperatureTotal,
      roomShare: temperatureTotal === 0 ? null : (room / temperatureTotal) * 100,
      coldShare: temperatureTotal === 0 ? null : (cold / temperatureTotal) * 100,
    },
    water,
    latencySeries: buildLatencySeries(transactions, filters.fromMs, filters.toMs).series,
    latencyHistogram: histogram(latencyValues, LATENCY_BINS),
    confidence: confidenceHistogram(transactions),
  }
}
