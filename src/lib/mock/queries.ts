import { DEFAULT_CONFIG } from './store'
import type { MockDb, Phase, Transaction } from './types'


export function isOnline(lastSeenAt: string | null, offlineAfterS: number, now = Date.now()): boolean {
  if (!lastSeenAt) return false
  const lastSeen = Date.parse(lastSeenAt)
  if (Number.isNaN(lastSeen)) return false
  return now - lastSeen < offlineAfterS * 1000
}

export interface Kpis {
  txToday: number
  txWeek: number
  txTotal: number
  acceptedTotal: number
  rejectedTotal: number
  rejNonPet: number
  rejLiquid: number
  rejOther: number
  completedTotal: number
  waterDispensedMl: number
}

export function getKpis(db: MockDb, deviceId: string, phase: Phase | 'all'): Kpis {
  const rows = db.transactions.filter(
    (txn) => txn.deviceId === deviceId && (phase === 'all' ? true : txn.phase === phase),
  )

  const dayStart = manilaStartOfDay(Date.now())
  const weekStart = manilaStartOfWeek(Date.now())

  const count = (predicate: (txn: Transaction) => boolean) => rows.filter(predicate).length

  return {
    txToday: count((txn) => Date.parse(txn.startedAt) >= dayStart),
    txWeek: count((txn) => Date.parse(txn.startedAt) >= weekStart),
    txTotal: rows.length,
    acceptedTotal: count((txn) => txn.validationResult === 'accepted'),
    rejectedTotal: count((txn) => txn.validationResult === 'rejected'),
    rejNonPet: count((txn) => txn.rejectReason === 'non_pet'),
    rejLiquid: count((txn) => txn.rejectReason === 'liquid_inside'),
    rejOther: count((txn) => txn.rejectReason === 'other'),
    completedTotal: count((txn) => txn.finalStatus === 'completed'),
    waterDispensedMl: rows
      .filter((txn) => txn.finalStatus === 'completed')
      .reduce((sum, txn) => sum + (txn.dispensedMl ?? 0), 0),
  }
}

const MNL_OFFSET_MS = 8 * 3_600_000

export function manilaStartOfDay(ms: number): number {
  const shifted = new Date(ms + MNL_OFFSET_MS)
  return Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - MNL_OFFSET_MS
}

export function manilaStartOfWeek(ms: number): number {
  const dayStart = manilaStartOfDay(ms)
  const weekday = new Date(dayStart + MNL_OFFSET_MS).getUTCDay()
  const daysSinceMonday = weekday === 0 ? 6 : weekday - 1
  return dayStart - daysSinceMonday * 86_400_000
}

export interface MockStats {
  transactions: number
  completed: number
  rejected: number
  openAlerts: number
  totalAlerts: number
  heartbeats: number
  events: number
  levelReadings: number
  maintenance: number
  ingestErrors: number
  unlabelled: number
  online: boolean
  binPct: number | null
  jugPct: number | null
  lastSeenAt: string | null
}

export function getStats(db: MockDb, deviceId: string, now = Date.now()): MockStats {
  const state = db.deviceStates[deviceId]
  const transactions = db.transactions.filter((row) => row.deviceId === deviceId)
  const device = db.devices.find((row) => row.id === deviceId)

  return {
    transactions: transactions.length,
    completed: transactions.filter((row) => row.finalStatus === 'completed').length,
    rejected: transactions.filter((row) => row.finalStatus === 'rejected').length,
    openAlerts: db.alerts.filter((row) => row.deviceId === deviceId && !row.resolvedAt).length,
    totalAlerts: db.alerts.filter((row) => row.deviceId === deviceId).length,
    heartbeats: db.heartbeats.filter((row) => row.deviceId === deviceId).length,
    events: db.events.filter((row) => row.deviceId === deviceId).length,
    levelReadings: db.levelReadings.filter((row) => row.deviceId === deviceId).length,
    maintenance: db.maintenanceEvents.filter((row) => row.deviceId === deviceId).length,
    ingestErrors: db.ingestErrors.filter((row) => row.deviceId === deviceId).length,
    unlabelled: transactions.filter((row) => !row.labelledAt).length,
    online: isOnline(device?.lastSeenAt ?? null, db.settings.offline_after_s, now),
    binPct: state?.binLevelPct ?? null,
    jugPct: state?.jugLevelPct ?? null,
    lastSeenAt: device?.lastSeenAt ?? null,
  }
}

export function getDeviceConfig(db: MockDb, deviceId: string) {
  return db.deviceStates[deviceId]?.reportedConfig ?? DEFAULT_CONFIG
}

export function listTransactions(
  db: MockDb,
  deviceId: string,
  limit = 50,
): Transaction[] {
  return [...db.transactions]
    .filter((row) => row.deviceId === deviceId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, limit)
}

export function listOpenAlerts(db: MockDb, deviceId: string) {
  return db.alerts
    .filter((row) => row.deviceId === deviceId && !row.resolvedAt)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
}

export function getHourlyToday(
  db: MockDb,
  deviceId: string,
  nowMs = Date.now(),
): Array<{ hour: number; count: number }> {
  const start = manilaStartOfDay(nowMs)
  const buckets = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }))

  for (const txn of db.transactions) {
    if (txn.deviceId !== deviceId) continue
    const at = Date.parse(txn.startedAt)
    if (Number.isNaN(at) || at < start) continue
    const hour = new Date(at + MNL_OFFSET_MS).getUTCHours()
    buckets[hour].count += 1
  }

  return buckets
}

export function getRecentAlerts(db: MockDb, deviceId: string, limit = 5) {
  return [...db.alerts]
    .filter((row) => row.deviceId === deviceId)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, limit)
}
