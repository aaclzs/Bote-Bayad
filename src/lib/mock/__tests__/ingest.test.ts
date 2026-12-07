import { describe, expect, it } from 'vitest'

import { mockIngest } from '../ingest'
import { MOCK_DEVICE_CODE, MOCK_DEVICE_TOKEN } from '../store'
import type { DeviceEvent } from '../types'
import { makeDb } from './helpers'

const RECEIVED = '2026-11-29T12:00:00.000Z'

function heartbeat(eventUid: string, occurredAt: string): DeviceEvent {
  return {
    eventUid,
    type: 'heartbeat',
    occurredAt,
    data: {
      uptime_s: 1_000,
      machine_state: 'idle',
      lockout_active: false,
      wifi_rssi_dbm: -55,
      gsm_rssi: 18,
      queue_depth: 0,
      network_latency_ms: 120,
    },
  }
}

function request(events: DeviceEvent[]) {
  return { device_code: MOCK_DEVICE_CODE, events }
}

describe('mock ingest', () => {
  it('rejects a bad token without storing anything', () => {
    const db = makeDb()
    const result = mockIngest(db, request([heartbeat('e1', RECEIVED)]), 'bb_dev_wrong', RECEIVED)
    expect(result.status).toBe(401)
    expect(db.events).toHaveLength(0)
    expect(db.heartbeats).toHaveLength(0)
  })

  it('ignores duplicate event uids', () => {
    const db = makeDb()
    const first = mockIngest(db, request([heartbeat('e1', RECEIVED)]), MOCK_DEVICE_TOKEN, RECEIVED)
    const second = mockIngest(db, request([heartbeat('e1', RECEIVED)]), MOCK_DEVICE_TOKEN, RECEIVED)

    expect(first.accepted).toEqual(['e1'])
    expect(second.accepted).toHaveLength(0)
    expect(second.duplicates).toEqual(['e1'])
    expect(db.events).toHaveLength(1)
    expect(db.heartbeats).toHaveLength(1)
  })

  it('reports a malformed event without failing the batch', () => {
    const db = makeDb()
    const result = mockIngest(
      db,
      request([
        heartbeat('e1', RECEIVED),
        {
          eventUid: 'e2',
          type: 'bottle_validation',
          occurredAt: RECEIVED,
          txnId: 'T1',
          data: { result: 'rejected', weight_g: 12 },
        },
      ]),
      MOCK_DEVICE_TOKEN,
      RECEIVED,
    )

    expect(result.status).toBe(200)
    expect(result.accepted).toEqual(['e1'])
    expect(result.rejected).toHaveLength(1)
    expect(result.rejected[0].error).toContain('reject_reason')
    expect(db.ingestErrors).toHaveLength(1)
    expect(db.transactions).toHaveLength(0)
  })

  it('keeps last seen moving forward on backfill', () => {
    const db = makeDb()
    mockIngest(db, request([heartbeat('e1', '2026-11-29T11:59:00.000Z')]), MOCK_DEVICE_TOKEN, '2026-11-29T12:00:00.000Z')
    const firstSeen = db.devices[0].lastSeenAt

    mockIngest(
      db,
      request([heartbeat('e2', '2026-11-26T09:00:00.000Z')]),
      MOCK_DEVICE_TOKEN,
      '2026-11-29T12:05:00.000Z',
    )

    expect(db.devices[0].lastSeenAt).toBe('2026-11-29T12:05:00.000Z')
    expect(firstSeen).toBe('2026-11-29T12:00:00.000Z')
  })

  it('clamps future timestamps and records a warning', () => {
    const db = makeDb()
    const future = '2026-11-29T12:10:00.000Z'
    const result = mockIngest(db, request([heartbeat('e1', future)]), MOCK_DEVICE_TOKEN, RECEIVED)

    expect(result.accepted).toEqual(['e1'])
    expect(db.events[0].occurredAt).toBe(RECEIVED)
    expect(db.ingestErrors[0].error).toContain('future')
  })

  it('clamps out-of-range levels and flags the reading', () => {
    const db = makeDb()
    const result = mockIngest(
      db,
      request([
        {
          eventUid: 'e1',
          type: 'level_reading',
          occurredAt: RECEIVED,
          data: {
            bin_level_pct: 128.5,
            jug_level_pct: -4,
            bin_bottle_count: 10,
            bin_weight_g: 220,
            jug_weight_g: 0,
          },
        },
      ]),
      MOCK_DEVICE_TOKEN,
      RECEIVED,
    )

    expect(result.accepted).toEqual(['e1'])
    expect(db.levelReadings[0]).toMatchObject({ binLevelPct: 100, jugLevelPct: 0, wasClamped: true })
  })

  it('updates an alert when its sms_result arrives in a later batch', () => {
    const db = makeDb()
    mockIngest(
      db,
      request([
        {
          eventUid: 'sms-1',
          type: 'sms_result',
          occurredAt: RECEIVED,
          data: { alert_uid: 'alert-1', sms_status: 'sent', sms_sent_at: RECEIVED },
        },
      ]),
      MOCK_DEVICE_TOKEN,
      RECEIVED,
    )
    expect(db.alerts).toHaveLength(0)

    mockIngest(
      db,
      request([
        {
          eventUid: 'alert-1',
          type: 'alert',
          occurredAt: RECEIVED,
          data: {
            alert_type: 'jug_low',
            severity: 'warning',
            message: 'Jug low',
            sms_status: 'pending',
          },
        },
      ]),
      MOCK_DEVICE_TOKEN,
      RECEIVED,
    )

    expect(db.alerts).toHaveLength(1)
    expect(db.alerts[0].smsStatus).toBe('sent')
    expect(db.alerts[0].smsSentAt).toBe(RECEIVED)
  })
})
