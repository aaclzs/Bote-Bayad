import { describe, expect, it } from 'vitest'

import { listMaintenanceEvents, maintenanceSummary } from '../maintenanceQueries'
import { addMaintenanceEvent, addTransaction, makeDb } from './helpers'

function seededDb() {
  const db = makeDb()
  addMaintenanceEvent(db, {
    eventUid: 'bin-1',
    kind: 'bin_emptied',
    occurredAt: '2026-11-20T08:00:00.000Z',
    bottleCountBefore: 40,
    levelBeforePct: 90,
    levelAfterPct: 0,
  })
  addMaintenanceEvent(db, {
    eventUid: 'jug-1',
    kind: 'jug_replaced',
    occurredAt: '2026-11-21T08:00:00.000Z',
    levelBeforePct: 0,
    levelAfterPct: 100,
  })
  addMaintenanceEvent(db, {
    eventUid: 'bin-2',
    kind: 'bin_emptied',
    occurredAt: '2026-11-22T08:00:00.000Z',
    bottleCountBefore: 50,
    levelBeforePct: 100,
    levelAfterPct: 0,
  })
  addMaintenanceEvent(db, {
    eventUid: 'jug-2',
    kind: 'jug_replaced',
    occurredAt: '2026-11-24T08:00:00.000Z',
    levelBeforePct: 0,
    levelAfterPct: 100,
  })
  addMaintenanceEvent(db, {
    eventUid: 'bin-3',
    kind: 'bin_emptied',
    occurredAt: '2026-11-26T08:00:00.000Z',
    bottleCountBefore: null,
    levelBeforePct: 100,
    levelAfterPct: 0,
  })

  for (let index = 0; index < 6; index += 1) {
    addTransaction(db, {
      txnId: `T${index}`,
      startedAt: `2026-11-2${index + 1}T09:00:00.000Z`,
      validationResult: 'accepted',
      finalStatus: 'completed',
      dispensedMl: 150,
    })
  }

  return db
}

describe('maintenance summary', () => {
  it('orders events newest first', () => {
    const events = listMaintenanceEvents(seededDb(), 'mock-device-0001')
    expect(events.map((event) => event.eventUid)).toEqual(['bin-3', 'jug-2', 'bin-2', 'jug-1', 'bin-1'])
  })

  it('computes intervals, bottles per cycle and transactions per jug', () => {
    const summary = maintenanceSummary(seededDb(), 'mock-device-0001')
    expect(summary.binEmptiedCount).toBe(3)
    expect(summary.jugReplacedCount).toBe(2)
    expect(summary.averageBinIntervalS).toBe(3 * 86_400)
    expect(summary.averageBottlesPerCycle).toBe(45)
    expect(summary.bottlesPerCycleN).toBe(2)
    expect(summary.completedTransactions).toBe(6)
    expect(summary.transactionsPerJug).toBe(3)
    expect(summary.lastBinEmptied?.eventUid).toBe('bin-3')
    expect(summary.lastJugReplaced?.eventUid).toBe('jug-2')
  })

  it('returns null for averages when there are too few events', () => {
    const db = makeDb()
    addMaintenanceEvent(db, {
      eventUid: 'bin-1',
      kind: 'bin_emptied',
      occurredAt: '2026-11-20T08:00:00.000Z',
      bottleCountBefore: null,
    })
    const summary = maintenanceSummary(db, 'mock-device-0001')
    expect(summary.averageBinIntervalS).toBeNull()
    expect(summary.averageBottlesPerCycle).toBeNull()
    expect(summary.transactionsPerJug).toBeNull()
  })
})
