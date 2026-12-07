import { formatInTimeZone } from 'date-fns-tz'

import { clamp, maxOf, mean, quantile, round } from '@/lib/math'
import { APP_TIMEZONE } from '@/lib/time'

import { smsStats, type SmsStats } from './alertQueries'
import type { Heartbeat, MockDb } from './types'

const MINUTE_MS = 60_000
const MAX_TIMELINE_SLOTS = 1_440

export interface UptimeResult {
  uptimePct: number | null
  downtimeS: number | null
  outageCount: number | null
  heartbeatCount: number
  windowS: number
}

export interface Outage {
  start: string
  end: string
  durationS: number
}

export interface LatencyStats {
  avg: number | null
  p50: number | null
  p95: number | null
  max: number | null
  n: number
}

export interface NetworkPoint {
  bucketStart: string
  label: string
  p50: number | null
  p95: number | null
  n: number
}

export interface SignalPoint {
  bucketStart: string
  label: string
  wifi: number | null
  gsm: number | null
  n: number
}

export interface HeartbeatSlot {
  start: string
  end: string
  present: boolean
}

export interface HeartbeatTimeline {
  slots: HeartbeatSlot[]
  slotSeconds: number
  expectedIntervalS: number
  presentCount: number
  slotCount: number
}

export interface SensorErrorGroup {
  sensor: string
  count: number
  latestAt: string
  latestCode: string | null
  latestMessage: string | null
}

export interface IngestIssue {
  id: number
  receivedAt: string
  eventUid: string | null
  error: string
}

export interface HealthResult {
  machine: UptimeResult
  connectivity: UptimeResult
  outages: Outage[]
  networkLatency: LatencyStats
  ingestDelay: LatencyStats
  networkSeries: NetworkPoint[]
  signal: SignalPoint[]
  heartbeatTimeline: HeartbeatTimeline
  sensorErrors: SensorErrorGroup[]
  sensorErrorCount: number
  ingestIssues: IngestIssue[]
  ingestIssueCount: number
  sms: SmsStats
  alertCount: number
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

function computeUptime(
  points: readonly number[],
  fromMs: number,
  toMs: number,
  gapS: number,
  clampStartToFirst: boolean,
  allowEmpty: boolean,
): UptimeResult {
  const inside = points.filter((point) => point >= fromMs && point <= toMs)
  if ((inside.length === 0 && !allowEmpty) || toMs <= fromMs) {
    return {
      uptimePct: null,
      downtimeS: null,
      outageCount: null,
      heartbeatCount: 0,
      windowS: Math.max(0, (toMs - fromMs) / 1_000),
    }
  }

  const windowStart =
    clampStartToFirst && inside.length > 0 ? Math.max(fromMs, Math.min(...inside)) : fromMs
  const windowS = (toMs - windowStart) / 1_000
  if (windowS <= 0) {
    return {
      uptimePct: null,
      downtimeS: null,
      outageCount: null,
      heartbeatCount: inside.length,
      windowS: 0,
    }
  }

  const sorted = [
    ...new Set([windowStart, ...inside.filter((point) => point >= windowStart), toMs]),
  ].sort((a, b) => a - b)
  let downtimeS = 0
  let outageCount = 0

  for (let index = 1; index < sorted.length; index += 1) {
    const gap = (sorted[index] - sorted[index - 1]) / 1_000
    if (gap > gapS) {
      downtimeS += gap
      outageCount += 1
    }
  }

  return {
    uptimePct: round(clamp(100 * (1 - downtimeS / windowS), 0, 100), 2),
    downtimeS: Math.round(downtimeS),
    outageCount,
    heartbeatCount: inside.length,
    windowS,
  }
}

function computeOutages(
  points: readonly number[],
  fromMs: number,
  toMs: number,
  gapS: number,
): Outage[] {
  const inside = points.filter((point) => point >= fromMs && point <= toMs)
  if (inside.length === 0) return []

  const sorted = [...new Set([fromMs, ...inside, toMs])].sort((a, b) => a - b)
  const outages: Outage[] = []

  for (let index = 1; index < sorted.length; index += 1) {
    const gap = (sorted[index] - sorted[index - 1]) / 1_000
    if (gap <= gapS) continue
    outages.push({
      start: new Date(sorted[index - 1]).toISOString(),
      end: new Date(sorted[index]).toISOString(),
      durationS: Math.round(gap),
    })
  }

  return outages
}

function chooseStepMs(fromMs: number, toMs: number, targetPoints = 240): number {
  const base = 5 * MINUTE_MS
  const raw = (toMs - fromMs) / base
  return base * Math.max(1, Math.ceil(raw / targetPoints))
}

function bucketLabel(ms: number): string {
  return formatInTimeZone(new Date(ms), APP_TIMEZONE, 'MMM d, h a')
}

function buildSignalSeries(
  heartbeats: readonly Heartbeat[],
  fromMs: number,
  toMs: number,
): SignalPoint[] {
  if (heartbeats.length === 0) return []
  const step = chooseStepMs(fromMs, toMs)
  const first = Math.floor(fromMs / step) * step
  const buckets = new Map<number, { wifi: number[]; gsm: number[] }>()

  for (const heartbeat of heartbeats) {
    const at = Date.parse(heartbeat.occurredAt)
    if (Number.isNaN(at)) continue
    const key = Math.floor((at - first) / step) * step + first
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { wifi: [], gsm: [] }
      buckets.set(key, bucket)
    }
    if (heartbeat.wifiRssiDbm !== null) bucket.wifi.push(heartbeat.wifiRssiDbm)
    if (heartbeat.gsmRssi !== null) bucket.gsm.push(heartbeat.gsmRssi)
  }

  const points: SignalPoint[] = []
  for (let start = first; start <= toMs; start += step) {
    const bucket = buckets.get(start)
    points.push({
      bucketStart: new Date(start).toISOString(),
      label: bucketLabel(start),
      wifi: bucket ? mean(bucket.wifi) : null,
      gsm: bucket ? mean(bucket.gsm) : null,
      n: bucket ? Math.max(bucket.wifi.length, bucket.gsm.length) : 0,
    })
  }
  return points
}

function buildNetworkSeries(
  heartbeats: readonly Heartbeat[],
  fromMs: number,
  toMs: number,
): NetworkPoint[] {
  if (heartbeats.length === 0) return []
  const step = chooseStepMs(fromMs, toMs)
  const first = Math.floor(fromMs / step) * step
  const buckets = new Map<number, number[]>()

  for (const heartbeat of heartbeats) {
    if (heartbeat.networkLatencyMs === null) continue
    const at = Date.parse(heartbeat.occurredAt)
    if (Number.isNaN(at)) continue
    const key = Math.floor((at - first) / step) * step + first
    const bucket = buckets.get(key)
    if (bucket) bucket.push(heartbeat.networkLatencyMs)
    else buckets.set(key, [heartbeat.networkLatencyMs])
  }

  const points: NetworkPoint[] = []
  for (let start = first; start <= toMs; start += step) {
    const values = buckets.get(start) ?? []
    points.push({
      bucketStart: new Date(start).toISOString(),
      label: bucketLabel(start),
      p50: quantile(values, 0.5),
      p95: quantile(values, 0.95),
      n: values.length,
    })
  }
  return points
}

function buildHeartbeatTimeline(
  heartbeats: readonly Heartbeat[],
  fromMs: number,
  toMs: number,
  heartbeatS: number,
): HeartbeatTimeline {
  const expectedIntervalMs = Math.max(1, heartbeatS) * 1_000
  const rawSlots = Math.max(1, Math.ceil((toMs - fromMs) / expectedIntervalMs))
  const factor = Math.max(1, Math.ceil(rawSlots / MAX_TIMELINE_SLOTS))
  const slotMs = expectedIntervalMs * factor
  const slotCount = Math.max(1, Math.ceil((toMs - fromMs) / slotMs))
  const present = new Set<number>()

  for (const heartbeat of heartbeats) {
    const at = Date.parse(heartbeat.occurredAt)
    if (Number.isNaN(at) || at < fromMs || at > toMs) continue
    const index = Math.floor((at - fromMs) / slotMs)
    if (index >= 0 && index < slotCount) present.add(index)
  }

  const slots: HeartbeatSlot[] = []
  for (let index = 0; index < slotCount; index += 1) {
    const start = fromMs + index * slotMs
    const end = Math.min(start + slotMs, toMs)
    slots.push({
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      present: present.has(index),
    })
  }

  return {
    slots,
    slotSeconds: Math.round(slotMs / 1_000),
    expectedIntervalS: Math.max(1, heartbeatS),
    presentCount: present.size,
    slotCount,
  }
}

function buildSensorErrors(db: MockDb, deviceId: string, fromMs: number, toMs: number) {
  const alerts = db.alerts.filter((alert) => {
    if (alert.deviceId !== deviceId || alert.type !== 'sensor_error') return false
    const at = Date.parse(alert.occurredAt)
    return !Number.isNaN(at) && at >= fromMs && at <= toMs
  })

  const groups = new Map<string, SensorErrorGroup>()
  for (const alert of alerts) {
    const sensor = typeof alert.details?.['sensor'] === 'string' ? alert.details['sensor'] : 'unknown'
    const code = typeof alert.details?.['code'] === 'string' ? alert.details['code'] : null
    const existing = groups.get(sensor)
    if (!existing) {
      groups.set(sensor, {
        sensor,
        count: 1,
        latestAt: alert.occurredAt,
        latestCode: code,
        latestMessage: alert.message,
      })
      continue
    }
    existing.count += 1
    if (alert.occurredAt > existing.latestAt) {
      existing.latestAt = alert.occurredAt
      existing.latestCode = code
      existing.latestMessage = alert.message
    }
  }

  return {
    groups: [...groups.values()].sort((a, b) => b.latestAt.localeCompare(a.latestAt)),
    total: alerts.length,
  }
}

export function buildHealth(
  db: MockDb,
  deviceId: string,
  fromMs: number,
  toMs: number,
  gapS: number,
  heartbeatS: number,
): HealthResult {
  const heartbeats = db.heartbeats.filter((heartbeat) => {
    if (heartbeat.deviceId !== deviceId) return false
    const at = Date.parse(heartbeat.occurredAt)
    return !Number.isNaN(at) && at >= fromMs && at <= toMs
  })
  const receivedHeartbeats = db.heartbeats.filter((heartbeat) => {
    if (heartbeat.deviceId !== deviceId) return false
    const at = Date.parse(heartbeat.receivedAt)
    return !Number.isNaN(at) && at >= fromMs && at <= toMs
  })

  const occurred = heartbeats.map((heartbeat) => Date.parse(heartbeat.occurredAt))
  const received = receivedHeartbeats.map((heartbeat) => Date.parse(heartbeat.receivedAt))
  const networkValues = heartbeats
    .map((heartbeat) => heartbeat.networkLatencyMs)
    .filter((value): value is number => value !== null)
  const ingestValues = receivedHeartbeats
    .map((heartbeat) => Date.parse(heartbeat.receivedAt) - Date.parse(heartbeat.occurredAt))
    .filter((value) => Number.isFinite(value))
  const alerts = db.alerts.filter((alert) => {
    if (alert.deviceId !== deviceId) return false
    const at = Date.parse(alert.occurredAt)
    return !Number.isNaN(at) && at >= fromMs && at <= toMs
  })
  const sensorErrors = buildSensorErrors(db, deviceId, fromMs, toMs)
  const ingestIssues = db.ingestErrors
    .filter((issue) => {
      if (issue.deviceId !== deviceId && issue.deviceId !== null) return false
      const at = Date.parse(issue.receivedAt)
      return !Number.isNaN(at) && at >= fromMs && at <= toMs
    })
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
    .map((issue) => ({
      id: issue.id,
      receivedAt: issue.receivedAt,
      eventUid: issue.eventUid,
      error: issue.error,
    }))

  return {
    machine: computeUptime(occurred, fromMs, toMs, gapS, true, false),
    connectivity: computeUptime(received, fromMs, toMs, gapS, false, occurred.length > 0),
    outages: computeOutages(occurred, fromMs, toMs, gapS),
    networkLatency: latencyStats(networkValues),
    ingestDelay: latencyStats(ingestValues),
    networkSeries: buildNetworkSeries(heartbeats, fromMs, toMs),
    signal: buildSignalSeries(heartbeats, fromMs, toMs),
    heartbeatTimeline: buildHeartbeatTimeline(heartbeats, fromMs, toMs, heartbeatS),
    sensorErrors: sensorErrors.groups,
    sensorErrorCount: sensorErrors.total,
    ingestIssues,
    ingestIssueCount: ingestIssues.length,
    sms: smsStats(alerts),
    alertCount: alerts.length,
  }
}
