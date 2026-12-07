import { emptyDb, MOCK_DEVICE_ID } from '../store'
import type { Heartbeat, LabAlertTrial, MaintenanceEvent, MockDb, Transaction } from '../types'

export function makeDb(): MockDb {
  return emptyDb()
}

export function makeTransaction(
  overrides: Partial<Transaction> & Pick<Transaction, 'txnId' | 'startedAt'>,
): Transaction {
  const { txnId, startedAt, ...rest } = overrides
  return {
    id: `txn-${txnId}`,
    deviceId: MOCK_DEVICE_ID,
    txnId,
    phase: 'lab',
    startedAt,
    validationResult: null,
    rejectReason: null,
    detectionClass: null,
    detectionConfidence: null,
    weightG: null,
    validationLatencyMs: null,
    creditMl: null,
    temperature: null,
    dispensedMl: null,
    dispenseDurationMs: null,
    finalStatus: 'in_progress',
    completedAt: null,
    expectedOutcome: null,
    measuredMl: null,
    labNote: null,
    labelledBy: null,
    labelledAt: null,
    ...rest,
  }
}

export function addTransaction(
  db: MockDb,
  overrides: Partial<Transaction> & Pick<Transaction, 'txnId' | 'startedAt'>,
): Transaction {
  const row = makeTransaction(overrides)
  db.transactions.push(row)
  return row
}

export function addHeartbeat(
  db: MockDb,
  occurredAt: string,
  receivedAt: string,
  values: Partial<Heartbeat> = {},
): Heartbeat {
  const row: Heartbeat = {
    deviceId: MOCK_DEVICE_ID,
    occurredAt,
    receivedAt,
    uptimeS: 1_000,
    wifiRssiDbm: -60,
    gsmRssi: 15,
    queueDepth: 0,
    networkLatencyMs: 100,
    ...values,
  }
  db.heartbeats.push(row)
  return row
}

export function addMaintenanceEvent(
  db: MockDb,
  overrides: Partial<MaintenanceEvent> & Pick<MaintenanceEvent, 'eventUid' | 'kind' | 'occurredAt'>,
): MaintenanceEvent {
  const { eventUid, kind, occurredAt, ...rest } = overrides
  const row: MaintenanceEvent = {
    id: `mnt-${eventUid}`,
    deviceId: MOCK_DEVICE_ID,
    eventUid,
    kind,
    occurredAt,
    levelBeforePct: null,
    levelAfterPct: null,
    bottleCountBefore: null,
    note: null,
    ...rest,
  }
  db.maintenanceEvents.push(row)
  return row
}

export function addAlertTrial(
  db: MockDb,
  overrides: Partial<LabAlertTrial> & Pick<LabAlertTrial, 'expectedAlert' | 'trialAt'>,
): LabAlertTrial {
  const { expectedAlert, trialAt, ...rest } = overrides
  const row: LabAlertTrial = {
    id: `trial-${trialAt}`,
    deviceId: MOCK_DEVICE_ID,
    trialAt,
    expectedAlert,
    alertReceived: true,
    smsReceived: true,
    note: null,
    createdBy: 'test-admin',
    ...rest,
  }
  db.labAlertTrials.push(row)
  return row
}
