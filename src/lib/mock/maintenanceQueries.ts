import { mean, round } from '@/lib/math'

import type { MaintenanceEvent, MockDb } from './types'

export interface MaintenanceSummary {
  lastBinEmptied: MaintenanceEvent | null
  lastJugReplaced: MaintenanceEvent | null
  averageBinIntervalS: number | null
  averageBottlesPerCycle: number | null
  bottlesPerCycleN: number
  transactionsPerJug: number | null
  completedTransactions: number
  binEmptiedCount: number
  jugReplacedCount: number
}

export function listMaintenanceEvents(db: MockDb, deviceId: string): MaintenanceEvent[] {
  return db.maintenanceEvents
    .filter((event) => event.deviceId === deviceId)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
}

export function maintenanceSummary(db: MockDb, deviceId: string): MaintenanceSummary {
  const events = listMaintenanceEvents(db, deviceId)
  const ascending = [...events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
  const binEvents = ascending.filter((event) => event.kind === 'bin_emptied')
  const jugEvents = ascending.filter((event) => event.kind === 'jug_replaced')

  const intervals: number[] = []
  for (let index = 1; index < binEvents.length; index += 1) {
    const previous = Date.parse(binEvents[index - 1].occurredAt)
    const current = Date.parse(binEvents[index].occurredAt)
    if (Number.isFinite(previous) && Number.isFinite(current) && current > previous) {
      intervals.push((current - previous) / 1_000)
    }
  }

  const bottleCounts = binEvents
    .map((event) => event.bottleCountBefore)
    .filter((value): value is number => value !== null)
  const completedTransactions = db.transactions.filter(
    (txn) => txn.deviceId === deviceId && txn.finalStatus === 'completed',
  ).length

  return {
    lastBinEmptied: [...binEvents].at(-1) ?? null,
    lastJugReplaced: [...jugEvents].at(-1) ?? null,
    averageBinIntervalS: intervals.length === 0 ? null : round(mean(intervals) ?? 0, 0),
    averageBottlesPerCycle:
      bottleCounts.length === 0 ? null : round(mean(bottleCounts) ?? 0, 1),
    bottlesPerCycleN: bottleCounts.length,
    transactionsPerJug:
      jugEvents.length === 0 ? null : round(completedTransactions / jugEvents.length, 1),
    completedTransactions,
    binEmptiedCount: binEvents.length,
    jugReplacedCount: jugEvents.length,
  }
}
