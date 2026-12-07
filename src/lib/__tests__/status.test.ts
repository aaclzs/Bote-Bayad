import { describe, expect, it } from 'vitest'

import { alertDisplayStatus } from '../mock/alertQueries'
import { MOCK_DEVICE_ID } from '../mock/store'
import { isClockSkew, transactionDisplayStatus } from '../mock/transactionQueries'
import type { Alert } from '../mock/types'
import { isOnline } from '../mock/queries'
import { makeTransaction } from '../mock/__tests__/helpers'

const NOW = Date.parse('2026-11-29T12:00:00.000Z')

function minutesAgo(minutes: number): string {
  return new Date(NOW - minutes * 60_000).toISOString()
}

function makeAlert(overrides: Partial<Alert> = {}): Alert {
  return {
    id: 'alert-1',
    deviceId: MOCK_DEVICE_ID,
    alertUid: 'alert-uid-1',
    type: 'jug_low',
    severity: 'warning',
    message: null,
    details: null,
    occurredAt: minutesAgo(10),
    smsStatus: 'sent',
    smsSentAt: minutesAgo(9),
    acknowledgedBy: null,
    acknowledgedAt: null,
    ackNote: null,
    resolvedAt: null,
    resolvedBy: null,
    ...overrides,
  }
}

describe('online/offline derivation', () => {
  it('uses the offline threshold', () => {
    expect(isOnline(minutesAgo(0.5), 90, NOW)).toBe(true)
    expect(isOnline(minutesAgo(2), 90, NOW)).toBe(false)
    expect(isOnline(null, 90, NOW)).toBe(false)
  })
})

describe('transaction status derivation', () => {
  it('shows in-progress rows older than ten minutes as incomplete', () => {
    const fresh = makeTransaction({
      txnId: 'T1',
      startedAt: minutesAgo(5),
      finalStatus: 'in_progress',
    })
    const old = makeTransaction({
      txnId: 'T2',
      startedAt: minutesAgo(11),
      finalStatus: 'in_progress',
    })
    expect(transactionDisplayStatus(fresh, NOW)).toBe('in_progress')
    expect(transactionDisplayStatus(old, NOW)).toBe('incomplete')
  })

  it('does not rewrite terminal states', () => {
    const rejected = makeTransaction({
      txnId: 'T3',
      startedAt: minutesAgo(20),
      finalStatus: 'rejected',
    })
    expect(transactionDisplayStatus(rejected, NOW)).toBe('rejected')
  })

  it('flags timestamps more than five minutes ahead', () => {
    const future = makeTransaction({
      txnId: 'T4',
      startedAt: new Date(NOW + 6 * 60_000).toISOString(),
    })
    const smallSkew = makeTransaction({
      txnId: 'T5',
      startedAt: new Date(NOW + 4 * 60_000).toISOString(),
    })
    expect(isClockSkew(future, NOW)).toBe(true)
    expect(isClockSkew(smallSkew, NOW)).toBe(false)
  })
})

describe('alert status derivation', () => {
  it('separates open, acknowledged and resolved', () => {
    expect(alertDisplayStatus(makeAlert())).toBe('open')
    expect(
      alertDisplayStatus(makeAlert({ acknowledgedAt: minutesAgo(5), acknowledgedBy: 'admin' })),
    ).toBe('acknowledged')
    expect(
      alertDisplayStatus(
        makeAlert({
          acknowledgedAt: minutesAgo(5),
          acknowledgedBy: 'admin',
          resolvedAt: minutesAgo(1),
          resolvedBy: 'heartbeat',
        }),
      ),
    ).toBe('resolved')
  })
})
