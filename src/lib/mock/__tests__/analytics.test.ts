import { describe, expect, it } from 'vitest'

import { buildAnalytics } from '../analyticsQueries'
import { buildHealth } from '../healthQueries'
import { addHeartbeat, addTransaction, makeDb } from './helpers'

const FROM = Date.parse('2026-11-28T16:00:00.000Z')
const TO = Date.parse('2026-11-29T15:59:59.999Z')

function seededDb() {
  const db = makeDb()
  addTransaction(db, {
    txnId: 'T1',
    startedAt: '2026-11-28T17:00:00.000Z',
    validationResult: 'accepted',
    finalStatus: 'completed',
    temperature: 'room',
    creditMl: 150,
    dispensedMl: 150,
    validationLatencyMs: 800,
    detectionConfidence: 0.9,
  })
  addTransaction(db, {
    txnId: 'T2',
    startedAt: '2026-11-28T18:00:00.000Z',
    validationResult: 'accepted',
    finalStatus: 'completed',
    temperature: 'cold',
    creditMl: 150,
    dispensedMl: 148,
    validationLatencyMs: 1200,
    detectionConfidence: 0.8,
  })
  addTransaction(db, {
    txnId: 'T3',
    startedAt: '2026-11-29T02:00:00.000Z',
    validationResult: 'rejected',
    rejectReason: 'non_pet',
    finalStatus: 'rejected',
    validationLatencyMs: 900,
    detectionConfidence: 0.7,
  })
  addTransaction(db, {
    txnId: 'T4',
    startedAt: '2026-11-29T03:00:00.000Z',
    validationResult: 'rejected',
    rejectReason: 'liquid_inside',
    finalStatus: 'rejected',
    validationLatencyMs: 1000,
    detectionConfidence: 0.6,
  })
  addTransaction(db, {
    txnId: 'T5',
    startedAt: '2026-11-29T04:00:00.000Z',
    validationResult: 'rejected',
    rejectReason: 'other',
    finalStatus: 'rejected',
    validationLatencyMs: 1100,
    detectionConfidence: 0.5,
  })
  return db
}

describe('analytics aggregation', () => {
  it('matches hand-counted KPIs and daily totals', () => {
    const analytics = buildAnalytics(seededDb(), 'mock-device-0001', {
      fromMs: FROM,
      toMs: TO,
      phase: 'all',
    })

    expect(analytics.summary.txCount).toBe(5)
    expect(analytics.summary.accepted).toBe(2)
    expect(analytics.summary.rejected).toBe(3)
    expect(analytics.summary.completed).toBe(2)
    expect(analytics.summary.dispensedMl).toBe(298)
    expect(analytics.summary.rejectionRate).toBe(60)
    expect(analytics.summary.acceptanceRate).toBe(40)
    expect(analytics.daily).toHaveLength(1)
    expect(analytics.daily[0]).toMatchObject({
      txCount: 5,
      accepted: 2,
      rejected: 3,
      rejNonPet: 1,
      rejLiquid: 1,
      rejOther: 1,
      dispensedMl: 298,
      room: 1,
      cold: 1,
    })
  })

  it('computes rejection shares, temperature and water', () => {
    const analytics = buildAnalytics(seededDb(), 'mock-device-0001', {
      fromMs: FROM,
      toMs: TO,
      phase: 'all',
    })

    const nonPet = analytics.rejections.find((row) => row.reason === 'non_pet')
    expect(nonPet?.count).toBe(1)
    expect(nonPet?.share ?? 0).toBeCloseTo(100 / 3, 6)
    expect(analytics.temperature).toMatchObject({
      room: 1,
      cold: 1,
      total: 2,
      roomShare: 50,
      coldShare: 50,
    })
    expect(analytics.water[0].dispensedMl).toBe(298)
    expect(analytics.water[0].cumulativeMl).toBe(298)
  })

  it('computes percentiles and histogram bins', () => {
    const analytics = buildAnalytics(seededDb(), 'mock-device-0001', {
      fromMs: FROM,
      toMs: TO,
      phase: 'all',
    })

    expect(analytics.summary.latency.n).toBe(5)
    expect(analytics.summary.latency.p50).toBe(1000)
    expect(analytics.summary.latency.p95).toBe(1180)
    expect(analytics.latencyHistogram.reduce((sum, bin) => sum + bin.count, 0)).toBe(5)
    expect(analytics.confidence.reduce((sum, bin) => sum + bin.total, 0)).toBe(5)
  })

  it('keeps the hourly trend continuous across the selected range', () => {
    const analytics = buildAnalytics(seededDb(), 'mock-device-0001', {
      fromMs: FROM,
      toMs: TO,
      phase: 'all',
    })

    expect(analytics.trendHourly).toHaveLength(24)
    expect(analytics.trendHourly.reduce((sum, row) => sum + row.total, 0)).toBe(5)
    expect(analytics.hourly.reduce((sum, row) => sum + row.count, 0)).toBe(5)
  })
})

describe('health aggregation', () => {
  it('computes uptime, downtime and outages from heartbeat gaps', () => {
    const db = makeDb()
    addHeartbeat(db, '2026-11-29T12:00:00.000Z', '2026-11-29T12:00:01.000Z')
    addHeartbeat(db, '2026-11-29T12:00:30.000Z', '2026-11-29T12:00:31.000Z')
    addHeartbeat(db, '2026-11-29T12:03:00.000Z', '2026-11-29T12:03:01.000Z')
    addHeartbeat(db, '2026-11-29T12:04:30.000Z', '2026-11-29T12:04:31.000Z')

    const health = buildHealth(
      db,
      'mock-device-0001',
      Date.parse('2026-11-29T12:00:00.000Z'),
      Date.parse('2026-11-29T12:05:00.000Z'),
      90,
      30,
    )

    expect(health.machine.heartbeatCount).toBe(4)
    expect(health.machine.downtimeS).toBe(150)
    expect(health.machine.outageCount).toBe(1)
    expect(health.machine.uptimePct).toBe(50)
    expect(health.outages).toHaveLength(1)
    expect(health.outages[0].durationS).toBe(150)
    expect(health.networkLatency.n).toBe(4)
    expect(health.heartbeatTimeline.presentCount).toBeGreaterThan(0)
  })

  it('returns null uptime when the range has no heartbeat', () => {
    const health = buildHealth(
      makeDb(),
      'mock-device-0001',
      Date.parse('2026-11-29T12:00:00.000Z'),
      Date.parse('2026-11-29T12:05:00.000Z'),
      90,
      30,
    )
    expect(health.machine.uptimePct).toBeNull()
    expect(health.connectivity.uptimePct).toBeNull()
  })
})
