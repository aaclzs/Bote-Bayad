import { checkDeviceToken, DEFAULT_CONFIG, nextId, RETENTION, trimInPlace } from './store'
import type {
  Alert,
  AlertType,
  DeviceEvent,
  FinalStatus,
  IngestRequest,
  IngestResult,
  MockDb,
  SmsStatus,
  Transaction,
} from './types'


const TERMINAL: FinalStatus[] = [
  'rejected',
  'completed',
  'cancelled_user',
  'cancelled_timeout',
  'cancelled_other',
  'dispense_error',
]

const TXN_EVENT_TYPES = new Set([
  'bottle_validation',
  'temperature_selected',
  'dispense_completed',
  'dispense_error',
  'credit_cancelled',
])

const KNOWN_TYPES = new Set([
  'boot',
  'heartbeat',
  'level_reading',
  'bottle_validation',
  'credit_cancelled',
  'temperature_selected',
  'dispense_completed',
  'dispense_error',
  'alert',
  'sms_result',
  'maintenance',
  'sensor_error',
])

const MAX_FUTURE_MS = 5 * 60_000

interface Ctx {
  db: MockDb
  deviceId: string
  deviceCode: string
  receivedAt: string
  terminalAt: Map<string, string>
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function clampPct(value: number | null): { value: number | null; clamped: boolean } {
  if (value === null) return { value: null, clamped: false }
  if (value < 0) return { value: 0, clamped: true }
  if (value > 100) return { value: 100, clamped: true }
  return { value, clamped: false }
}

function openAlert(ctx: Ctx, type: AlertType, sensor?: string | null): Alert | undefined {
  return ctx.db.alerts.find(
    (alert) =>
      alert.deviceId === ctx.deviceId &&
      alert.type === type &&
      !alert.resolvedAt &&
      ((alert.details?.['sensor'] as string | undefined) ?? '') === (sensor ?? ''),
  )
}

function resolveAlerts(ctx: Ctx, types: AlertType[], by: Alert['resolvedBy'], at: string): void {
  ctx.db.alerts.forEach((alert) => {
    if (alert.deviceId !== ctx.deviceId || alert.resolvedAt) return
    if (!types.includes(alert.type)) return
    alert.resolvedAt = at
    alert.resolvedBy = by
  })
}

function config(ctx: Ctx) {
  return ctx.db.deviceStates[ctx.deviceId]?.reportedConfig ?? DEFAULT_CONFIG
}

function lastTerminalTimestamp(ctx: Ctx, txnId: string): string | null {
  const cached = ctx.terminalAt.get(txnId)
  if (cached) return cached
  let latest: string | null = null
  ctx.db.events.forEach((event) => {
    if (event.deviceId !== ctx.deviceId || event.txnId !== txnId) return
    const terminal =
      event.type === 'dispense_completed' ||
      event.type === 'dispense_error' ||
      event.type === 'credit_cancelled' ||
      (event.type === 'bottle_validation' && event.payload['result'] === 'rejected')
    if (!terminal) return
    if (!latest || event.occurredAt > latest) latest = event.occurredAt
  })
  if (latest) ctx.terminalAt.set(txnId, latest)
  return latest
}

function markTerminal(ctx: Ctx, txn: Transaction, status: FinalStatus, at: string): void {
  if (TERMINAL.includes(txn.finalStatus)) {
    const previousAt = lastTerminalTimestamp(ctx, txn.txnId)
    if (previousAt && previousAt > at) return
  }
  txn.finalStatus = status
  ctx.terminalAt.set(txn.txnId, at)
}

function upsertTransaction(ctx: Ctx, event: DeviceEvent, txnId: string): Transaction {
  let txn = ctx.db.transactions.find(
    (row) => row.deviceId === ctx.deviceId && row.txnId === txnId,
  )
  if (!txn) {
    const device = ctx.db.devices.find((row) => row.id === ctx.deviceId)
    txn = {
      id: nextId('txn'),
      deviceId: ctx.deviceId,
      txnId,
      phase: device?.phase ?? 'lab',
      startedAt: event.occurredAt,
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
    }
    ctx.db.transactions.push(txn)
  }
  if (event.occurredAt < txn.startedAt) txn.startedAt = event.occurredAt
  return txn
}

function applyEvent(ctx: Ctx, event: DeviceEvent): void {
  const { db, deviceId } = ctx
  const data = event.data ?? {}
  const state = db.deviceStates[deviceId]
  const device = db.devices.find((row) => row.id === deviceId)

  switch (event.type) {
    case 'boot': {
      if (device && data.firmware_version) device.firmwareVersion = data.firmware_version
      if (state && data.config) state.reportedConfig = data.config
      break
    }

    case 'heartbeat': {
      const already = db.heartbeats.some(
        (row) => row.deviceId === deviceId && row.occurredAt === event.occurredAt,
      )
      if (!already) {
        db.heartbeats.push({
          deviceId,
          occurredAt: event.occurredAt,
          receivedAt: ctx.receivedAt,
          uptimeS: num(data.uptime_s),
          wifiRssiDbm: num(data.wifi_rssi_dbm),
          gsmRssi: num(data.gsm_rssi),
          queueDepth: num(data.queue_depth),
          networkLatencyMs: num(data.network_latency_ms),
        })
        trimInPlace(db.heartbeats, RETENTION.heartbeats)
      }
      if (state && (!state.updatedAt || event.occurredAt >= state.updatedAt)) {
        state.machineState = data.machine_state ?? state.machineState
        state.lockoutActive = Boolean(data.lockout_active ?? state.lockoutActive)
        state.wifiRssiDbm = num(data.wifi_rssi_dbm) ?? state.wifiRssiDbm
        state.gsmRssi = num(data.gsm_rssi) ?? state.gsmRssi
        state.queueDepth = num(data.queue_depth) ?? state.queueDepth
        state.uptimeS = num(data.uptime_s) ?? state.uptimeS
        state.updatedAt = event.occurredAt
      }
      resolveAlerts(ctx, ['device_offline'], 'heartbeat', event.occurredAt)
      break
    }

    case 'level_reading': {
      const bin = clampPct(num(data.bin_level_pct))
      const jug = clampPct(num(data.jug_level_pct))
      const wasClamped = bin.clamped || jug.clamped

      const already = db.levelReadings.some(
        (row) => row.deviceId === deviceId && row.occurredAt === event.occurredAt,
      )
      if (!already) {
        db.levelReadings.push({
          deviceId,
          occurredAt: event.occurredAt,
          binLevelPct: bin.value,
          jugLevelPct: jug.value,
          binBottleCount: num(data.bin_bottle_count),
          binWeightG: num(data.bin_weight_g),
          jugWeightG: num(data.jug_weight_g),
          wasClamped,
        })
        trimInPlace(db.levelReadings, RETENTION.levelReadings)
      }

      if (state && (!state.levelsUpdatedAt || event.occurredAt >= state.levelsUpdatedAt)) {
        state.binLevelPct = bin.value ?? state.binLevelPct
        state.jugLevelPct = jug.value ?? state.jugLevelPct
        state.binBottleCount = num(data.bin_bottle_count) ?? state.binBottleCount
        state.binWeightG = num(data.bin_weight_g) ?? state.binWeightG
        state.jugWeightG = num(data.jug_weight_g) ?? state.jugWeightG
        state.levelsUpdatedAt = event.occurredAt
        state.updatedAt = event.occurredAt

        const limits = config(ctx)
        if (state.binLevelPct !== null) {
          state.binStatus = state.binLevelPct >= limits.bin_full_pct ? 'full' : 'ok'
        }
        if (state.jugLevelPct !== null) {
          state.jugStatus =
            state.jugLevelPct <= 0
              ? 'empty'
              : state.jugLevelPct <= limits.jug_low_pct
                ? 'low'
                : 'ok'
          state.lockoutActive = state.jugStatus !== 'ok'
        }

        if (state.jugLevelPct !== null && state.jugLevelPct > limits.jug_low_pct + 10) {
          resolveAlerts(ctx, ['jug_low', 'jug_empty'], 'level_recovered', event.occurredAt)
        }
        if (state.binLevelPct !== null && state.binLevelPct < limits.bin_full_pct) {
          resolveAlerts(ctx, ['bin_full'], 'level_recovered', event.occurredAt)
        }
      }
      break
    }

    case 'bottle_validation': {
      const txn = upsertTransaction(ctx, event, event.txnId!)
      txn.validationResult = data.result ?? null
      txn.rejectReason = data.reject_reason ?? null
      txn.detectionClass = str(data.detection_class)
      txn.detectionConfidence = num(data.detection_confidence)
      txn.weightG = num(data.weight_g)
      txn.validationLatencyMs = num(data.validation_latency_ms)
      txn.creditMl = num(data.credit_ml)
      if (data.result === 'rejected') {
        markTerminal(ctx, txn, 'rejected', event.occurredAt)
      } else if (data.result === 'accepted' && TERMINAL.includes(txn.finalStatus) === false) {
        txn.finalStatus = 'in_progress'
      }
      break
    }

    case 'temperature_selected': {
      const txn = upsertTransaction(ctx, event, event.txnId!)
      txn.temperature = data.temperature ?? txn.temperature
      break
    }

    case 'dispense_completed': {
      const txn = upsertTransaction(ctx, event, event.txnId!)
      txn.dispensedMl = num(data.dispensed_ml)
      txn.dispenseDurationMs = num(data.duration_ms)
      txn.temperature = data.temperature ?? txn.temperature
      markTerminal(ctx, txn, 'completed', event.occurredAt)
      if (txn.finalStatus === 'completed') txn.completedAt = event.occurredAt
      break
    }

    case 'dispense_error': {
      const txn = upsertTransaction(ctx, event, event.txnId!)
      markTerminal(ctx, txn, 'dispense_error', event.occurredAt)
      break
    }

    case 'credit_cancelled': {
      const txn = upsertTransaction(ctx, event, event.txnId!)
      const map: Record<string, FinalStatus> = {
        user: 'cancelled_user',
        idle_timeout: 'cancelled_timeout',
        container_timeout: 'cancelled_timeout',
        system: 'cancelled_other',
      }
      markTerminal(ctx, txn, map[data.cause ?? 'system'] ?? 'cancelled_other', event.occurredAt)
      break
    }

    case 'alert': {
      const type = (data.alert_type ?? 'sensor_error') as AlertType
      const sensor = (data.details?.['sensor'] as string | undefined) ?? null
      if (openAlert(ctx, type, sensor)) break
      db.alerts.push({
        id: nextId('alert'),
        deviceId,
        alertUid: event.eventUid,
        type,
        severity: data.severity ?? 'warning',
        message: str(data.message),
        details: data.details ?? null,
        occurredAt: event.occurredAt,
        smsStatus: normalizeSms(data.sms_status),
        smsSentAt: str(data.sms_sent_at),
        acknowledgedBy: null,
        acknowledgedAt: null,
        ackNote: null,
        resolvedAt: null,
        resolvedBy: null,
      })
      trimInPlace(db.alerts, RETENTION.alerts)
      break
    }

    case 'sensor_error': {
      const sensor = str(data.sensor) ?? 'unknown'
      if (openAlert(ctx, 'sensor_error', sensor)) break
      db.alerts.push({
        id: nextId('alert'),
        deviceId,
        alertUid: event.eventUid,
        type: 'sensor_error',
        severity: data.severity ?? 'warning',
        message: str(data.message) ?? `Sensor error reported by ${sensor}`,
        details: { sensor, code: data.code ?? null },
        occurredAt: event.occurredAt,
        smsStatus: normalizeSms(data.sms_status),
        smsSentAt: null,
        acknowledgedBy: null,
        acknowledgedAt: null,
        ackNote: null,
        resolvedAt: data.code === 'ok' ? event.occurredAt : null,
        resolvedBy: data.code === 'ok' ? 'manual' : null,
      })
      break
    }

    case 'sms_result': {
      applySmsResult(ctx, str(data.alert_uid), normalizeSms(data.sms_status), str(data.sms_sent_at))
      break
    }

    case 'maintenance': {
      const kind = data.kind === 'jug_replaced' ? 'jug_replaced' : 'bin_emptied'
      db.maintenanceEvents.push({
        id: nextId('mnt'),
        deviceId,
        eventUid: event.eventUid,
        kind,
        occurredAt: event.occurredAt,
        levelBeforePct: num(data.level_before_pct),
        levelAfterPct: num(data.level_after_pct),
        bottleCountBefore: num(data.bottle_count_before),
        note: null,
      })
      if (kind === 'jug_replaced') {
        resolveAlerts(ctx, ['jug_low', 'jug_empty'], 'maintenance_event', event.occurredAt)
        if (state) {
          state.jugStatus = 'ok'
          state.lockoutActive = false
        }
      } else {
        resolveAlerts(ctx, ['bin_full'], 'maintenance_event', event.occurredAt)
        if (state) {
          state.binStatus = 'ok'
          state.binBottleCount = 0
        }
      }
      break
    }

    default:
      break
  }
}

function normalizeSms(value: unknown): SmsStatus {
  return value === 'sent' || value === 'failed' || value === 'not_applicable' || value === 'pending'
    ? value
    : 'pending'
}

function applySmsResult(ctx: Ctx, alertUid: string | null, status: SmsStatus, sentAt: string | null): void {
  if (!alertUid) return
  const alert = ctx.db.alerts.find(
    (row) => row.deviceId === ctx.deviceId && row.alertUid === alertUid,
  )
  if (!alert) return
  alert.smsStatus = status
  alert.smsSentAt = sentAt ?? alert.smsSentAt ?? ctx.receivedAt
}

function replayPendingSms(ctx: Ctx): void {
  ctx.db.events.forEach((event) => {
    if (event.deviceId !== ctx.deviceId || event.type !== 'sms_result') return
    const uid = str(event.payload['alert_uid'])
    if (!uid) return
    const alert = ctx.db.alerts.find((row) => row.deviceId === ctx.deviceId && row.alertUid === uid)
    if (!alert || alert.smsStatus !== 'pending') return
    applySmsResult(ctx, uid, normalizeSms(event.payload['sms_status']), str(event.payload['sms_sent_at']))
  })
}

function validateEvent(event: DeviceEvent): { ok: true } | { ok: false; error: string } {
  if (!event || typeof event !== 'object') return { ok: false, error: 'event is not an object' }
  if (!event.eventUid) return { ok: false, error: 'missing event_uid' }
  if (!event.type || !KNOWN_TYPES.has(event.type)) {
    return { ok: false, error: `unknown event type: ${String(event.type)}` }
  }
  if (!event.occurredAt || Number.isNaN(Date.parse(event.occurredAt))) {
    return { ok: false, error: 'occurred_at is not a valid timestamp' }
  }
  if (TXN_EVENT_TYPES.has(event.type) && !event.txnId) {
    return { ok: false, error: 'txn_id is required for transaction events' }
  }

  const data = event.data ?? {}

  if (event.type === 'bottle_validation') {
    if (data.result !== 'accepted' && data.result !== 'rejected') {
      return { ok: false, error: 'result must be accepted or rejected' }
    }
    if (data.result === 'rejected' && !data.reject_reason) {
      return { ok: false, error: 'rejected validation without reject_reason' }
    }
    if (data.result === 'accepted' && data.reject_reason) {
      return { ok: false, error: 'accepted validation must not carry a reject_reason' }
    }
    if (data.reject_reason && !['non_pet', 'liquid_inside', 'other'].includes(data.reject_reason)) {
      return { ok: false, error: `unknown reject_reason: ${data.reject_reason}` }
    }
    if (num(data.validation_latency_ms) !== null && (data.validation_latency_ms as number) < 0) {
      return { ok: false, error: 'validation_latency_ms must not be negative' }
    }
    if (num(data.detection_confidence) !== null) {
      const confidence = data.detection_confidence as number
      if (confidence < 0 || confidence > 1) return { ok: false, error: 'detection_confidence must be 0..1' }
    }
  }

  if (event.type === 'level_reading') {
    for (const key of ['bin_level_pct', 'jug_level_pct'] as const) {
      const value = num(data[key])
      if (value !== null && (value < -50 || value > 150)) {
        return { ok: false, error: `${key} out of range: ${value}` }
      }
    }
  }

  if (event.type === 'maintenance' && data.kind !== 'bin_emptied' && data.kind !== 'jug_replaced') {
    return { ok: false, error: 'maintenance kind must be bin_emptied or jug_replaced' }
  }

  return { ok: true }
}

export function applyIngest(
  db: MockDb,
  deviceId: string,
  deviceCode: string,
  events: DeviceEvent[],
  receivedAt: string = new Date().toISOString(),
): IngestResult {
  const ctx: Ctx = { db, deviceId, deviceCode, receivedAt, terminalAt: new Map() }
  const accepted: string[] = []
  const duplicates: string[] = []
  const rejected: Array<{ eventUid: string | null; error: string }> = []

  const seen = new Set(
    db.events.filter((row) => row.deviceId === deviceId).map((row) => row.eventUid),
  )

  const ordered = [...events].sort((a, b) => {
    const at = Date.parse(a.occurredAt || '')
    const bt = Date.parse(b.occurredAt || '')
    return (Number.isNaN(at) ? 0 : at) - (Number.isNaN(bt) ? 0 : bt)
  })

  const process = (event: DeviceEvent) => {
    if (!event?.eventUid) {
      rejected.push({ eventUid: null, error: 'missing event_uid' })
      return
    }
    if (seen.has(event.eventUid)) {
      duplicates.push(event.eventUid)
      return
    }

    const verdict = validateEvent(event)
    if (!verdict.ok) {
      ctx.db.ingestErrors.push({
        id: nextSeq(),
        deviceId: ctx.deviceId,
        receivedAt: ctx.receivedAt,
        eventUid: event.eventUid,
        error: verdict.error,
        raw: event as unknown as Record<string, unknown>,
      })
      trimInPlace(ctx.db.ingestErrors, RETENTION.ingestErrors)
      rejected.push({ eventUid: event.eventUid, error: verdict.error })
      return
    }

    let occurredAt = event.occurredAt
    const futureBy = Date.parse(occurredAt) - Date.parse(ctx.receivedAt)
    if (futureBy > MAX_FUTURE_MS) {
      occurredAt = ctx.receivedAt
      ctx.db.ingestErrors.push({
        id: nextSeq(),
        deviceId: ctx.deviceId,
        receivedAt: ctx.receivedAt,
        eventUid: event.eventUid,
        error: `occurred_at was ${Math.round(futureBy / 60_000)} min in the future; clamped to received_at`,
        raw: event as unknown as Record<string, unknown>,
      })
      trimInPlace(ctx.db.ingestErrors, RETENTION.ingestErrors)
    }

    const normalized: DeviceEvent = { ...event, occurredAt }
    seen.add(normalized.eventUid)

    ctx.db.events.push({
      id: nextSeq(),
      deviceId: ctx.deviceId,
      eventUid: normalized.eventUid,
      type: normalized.type,
      txnId: normalized.txnId ?? null,
      occurredAt,
      receivedAt: ctx.receivedAt,
      payload: (normalized.data ?? {}) as Record<string, unknown>,
    })
    trimInPlace(ctx.db.events, RETENTION.events)

    const device = ctx.db.devices.find((row) => row.id === ctx.deviceId)
    if (device) {
      if (!device.lastSeenAt || ctx.receivedAt > device.lastSeenAt) device.lastSeenAt = ctx.receivedAt
    }

    applyEvent(ctx, normalized)
    accepted.push(normalized.eventUid)
  }

  ordered.filter((event) => event.type !== 'sms_result').forEach(process)
  ordered.filter((event) => event.type === 'sms_result').forEach(process)
  replayPendingSms(ctx)

  trimInPlace(ctx.db.transactions, RETENTION.transactions)

  return { status: 200, accepted, duplicates, rejected }
}

let sequence = Date.now() % 1_000_000_000
function nextSeq(): number {
  sequence += 1
  return sequence
}

export function mockIngest(
  db: MockDb,
  request: IngestRequest,
  token: string | null,
  receivedAt: string = new Date().toISOString(),
): IngestResult {
  if (!checkDeviceToken(token)) {
    return {
      status: 401,
      accepted: [],
      duplicates: [],
      rejected: [{ eventUid: null, error: 'invalid device token' }],
    }
  }

  const device = db.devices.find((row) => row.deviceCode === request.device_code)
  if (!device || !device.isActive) {
    return {
      status: 401,
      accepted: [],
      duplicates: [],
      rejected: [{ eventUid: null, error: 'unknown or inactive device' }],
    }
  }

  if (!Array.isArray(request.events)) {
    return {
      status: 422,
      accepted: [],
      duplicates: [],
      rejected: [{ eventUid: null, error: 'events must be an array' }],
    }
  }

  if (request.events.length > 100) {
    return {
      status: 422,
      accepted: [],
      duplicates: [],
      rejected: [{ eventUid: null, error: 'more than 100 events in one request' }],
    }
  }

  return applyIngest(db, device.id, device.deviceCode, request.events, receivedAt)
}
