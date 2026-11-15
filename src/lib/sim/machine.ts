import type {
  AlertType,
  DeviceEvent,
  Phase,
  ReportedConfig,
  RejectReason,
  Temperature,
} from '../mock/types'
import { createRng, type Rng } from './random'


export const MOCK_CONFIG: ReportedConfig = {
  credit_ml: 150,
  idle_choose_s: 15,
  idle_prompt_s: 10,
  container_wait_s: 20,
  jug_low_pct: 20,
  bin_full_pct: 90,
}

export const BIN_CAPACITY_BOTTLES = 45
export const JUG_CAPACITY_ML = 3_000
export const HEARTBEAT_MS = 30_000
export const BACKFILL_HEARTBEAT_MS = 60_000

const MNL_OFFSET_MS = 8 * 3_600_000
const DAY_MS = 86_400_000

export function manilaHour(ms: number): number {
  return new Date(ms + MNL_OFFSET_MS).getUTCHours()
}

export function manilaDayStart(ms: number): number {
  const shifted = new Date(ms + MNL_OFFSET_MS)
  return (
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - MNL_OFFSET_MS
  )
}

export interface MachineOptions {
  deviceCode?: string
  phase?: Phase
  seed?: number | string
  startMs?: number
}

export interface Machine {
  rng: Rng
  deviceCode: string
  phase: Phase
  seq: number
  txnSeq: number
  binPct: number
  jugPct: number
  bottleCount: number
  binWeightG: number
  config: ReportedConfig
  booted: boolean
  bootMs: number
  lastHeartbeatMs: number
  nextTxnMs: number
  openAlerts: Set<AlertType>
  pendingSms: Array<{ alertUid: string; dueMs: number; status: 'sent' | 'failed' }>
}

export function createMachine(options: MachineOptions = {}): Machine {
  const startMs = options.startMs ?? Date.now()
  return {
    rng: createRng(options.seed ?? 20261110),
    deviceCode: options.deviceCode ?? 'BB-001',
    phase: options.phase ?? 'lab',
    seq: 0,
    txnSeq: 0,
    binPct: 32,
    jugPct: 78,
    bottleCount: 14,
    binWeightG: 14 * 22,
    config: MOCK_CONFIG,
    booted: false,
    bootMs: startMs,
    lastHeartbeatMs: startMs,
    nextTxnMs: startMs + 4_000,
    openAlerts: new Set(),
    pendingSms: [],
  }
}

function iso(ms: number): string {
  return new Date(ms).toISOString()
}

function uid(machine: Machine): string {
  machine.seq += 1
  return `${machine.deviceCode}-${String(machine.seq).padStart(6, '0')}`
}

function nextTxnId(machine: Machine): string {
  machine.txnSeq += 1
  return `${machine.deviceCode}-T${String(machine.txnSeq).padStart(6, '0')}`
}

export function bootEvent(machine: Machine, atMs: number): DeviceEvent {
  return {
    eventUid: uid(machine),
    type: 'boot',
    occurredAt: iso(atMs),
    data: {
      firmware_version: '1.4.2-mock',
      reset_reason: 'power_on',
      config: machine.config,
    },
  }
}

export function heartbeatEvent(machine: Machine, atMs: number): DeviceEvent {
  const uptimeS = Math.max(0, Math.round((atMs - machine.bootMs) / 1000))
  return {
    eventUid: uid(machine),
    type: 'heartbeat',
    occurredAt: iso(atMs),
    data: {
      uptime_s: uptimeS,
      machine_state: machine.jugPct <= 0 ? 'locked_low_jug' : 'idle',
      lockout_active: machine.jugPct <= machine.config.jug_low_pct,
      wifi_rssi_dbm: machine.rng.int(-72, -48),
      gsm_rssi: machine.rng.int(12, 24),
      queue_depth: 0,
      network_latency_ms: machine.rng.int(45, 210),
    },
  }
}

function levelReadingEvent(machine: Machine, atMs: number): DeviceEvent {
  return {
    eventUid: uid(machine),
    type: 'level_reading',
    occurredAt: iso(atMs),
    data: {
      bin_level_pct: Math.round(machine.binPct * 10) / 10,
      jug_level_pct: Math.round(machine.jugPct * 10) / 10,
      bin_bottle_count: machine.bottleCount,
      bin_weight_g: Math.round(machine.binWeightG * 10) / 10,
      jug_weight_g: Math.round((machine.jugPct / 100) * JUG_CAPACITY_ML),
    },
  }
}

function alertEvent(machine: Machine, type: AlertType, atMs: number): DeviceEvent {
  const severity = type === 'jug_empty' || type === 'bin_full' ? 'critical' : 'warning'
  const message =
    type === 'jug_low'
      ? 'Water jug below the low threshold.'
      : type === 'jug_empty'
        ? 'Water jug is empty; bottles are refused.'
        : type === 'bin_full'
          ? 'Collection bin is full.'
          : type === 'device_offline'
            ? 'Device is offline.'
            : 'Sensor error reported by the machine.'

  machine.openAlerts.add(type)

  const event: DeviceEvent = {
    eventUid: uid(machine),
    type: 'alert',
    occurredAt: iso(atMs),
    data: {
      alert_type: type,
      severity,
      message,
      sms_status: 'pending',
      details: { jug_level_pct: Math.round(machine.jugPct), bin_level_pct: Math.round(machine.binPct) },
    },
  }

  machine.pendingSms.push({
    alertUid: event.eventUid,
    dueMs: atMs + machine.rng.int(15_000, 45_000),
    status: machine.rng.chance(0.92) ? 'sent' : 'failed',
  })

  return event
}

function maintenanceEvent(
  machine: Machine,
  kind: 'bin_emptied' | 'jug_replaced',
  atMs: number,
  beforePct: number,
  afterPct: number,
): DeviceEvent {
  return {
    eventUid: uid(machine),
    type: 'maintenance',
    occurredAt: iso(atMs),
    data: {
      kind,
      level_before_pct: beforePct,
      level_after_pct: afterPct,
      bottle_count_before: kind === 'bin_emptied' ? machine.bottleCount : undefined,
    },
  }
}

export interface TransactionOutcome {
  accepted: boolean
  rejectReason: RejectReason | null
  temperature: Temperature
  dispensedMl: number
}

function pickRejection(machine: Machine): RejectReason {
  return machine.rng.weighted<RejectReason>([
    { value: 'non_pet', weight: 45 },
    { value: 'liquid_inside', weight: 35 },
    { value: 'other', weight: 20 },
  ])
}

export function bottleTransaction(machine: Machine, atMs: number): DeviceEvent[] {
  const events: DeviceEvent[] = []
  const txnId = nextTxnId(machine)
  const accepted = machine.rng.chance(0.7)
  const outcome: TransactionOutcome = {
    accepted,
    rejectReason: accepted ? null : pickRejection(machine),
    temperature: machine.rng.chance(0.55) ? 'room' : 'cold',
    dispensedMl: machine.rng.float(148, 152, 1),
  }

  events.push({
    eventUid: uid(machine),
    type: 'bottle_validation',
    occurredAt: iso(atMs),
    txnId,
    data: {
      result: accepted ? 'accepted' : 'rejected',
      reject_reason: accepted ? undefined : (outcome.rejectReason ?? 'other'),
      weight_g: accepted ? machine.rng.float(18, 28, 1) : machine.rng.float(4, 42, 1),
      detection_class: accepted ? 'pet_bottle' : pickRejectionClassName(machine, outcome.rejectReason),
      detection_confidence: accepted ? machine.rng.float(0.82, 0.99, 4) : machine.rng.float(0.55, 0.93, 4),
      validation_latency_ms: machine.rng.int(620, 1_450),
      credit_ml: accepted ? machine.config.credit_ml : 0,
    },
  })

  if (!accepted) return events

  const choiceMs = atMs + machine.rng.int(1_500, 4_000)
  const dispenseMs = choiceMs + machine.rng.int(1_200, 3_000)
  const levelMs = dispenseMs + 400

  events.push({
    eventUid: uid(machine),
    type: 'temperature_selected',
    occurredAt: iso(choiceMs),
    txnId,
    data: { temperature: outcome.temperature },
  })

  events.push({
    eventUid: uid(machine),
    type: 'dispense_completed',
    occurredAt: iso(dispenseMs),
    txnId,
    data: {
      temperature: outcome.temperature,
      target_ml: machine.config.credit_ml,
      dispensed_ml: outcome.dispensedMl,
      duration_ms: machine.rng.int(5_200, 8_800),
    },
  })

  machine.bottleCount += 1
  machine.binWeightG += machine.rng.float(18, 28, 1)
  machine.binPct = Math.min(100, (machine.bottleCount / BIN_CAPACITY_BOTTLES) * 100)
  machine.jugPct = Math.max(0, machine.jugPct - (outcome.dispensedMl / JUG_CAPACITY_ML) * 100)

  events.push(levelReadingEvent(machine, levelMs))

  const low = machine.config.jug_low_pct
  const full = machine.config.bin_full_pct

  if (machine.jugPct <= 0 && !machine.openAlerts.has('jug_empty')) {
    events.push(alertEvent(machine, 'jug_empty', levelMs + 500))
  } else if (machine.jugPct <= low && !machine.openAlerts.has('jug_low')) {
    events.push(alertEvent(machine, 'jug_low', levelMs + 500))
  }

  if (machine.binPct >= full && !machine.openAlerts.has('bin_full')) {
    events.push(alertEvent(machine, 'bin_full', levelMs + 500))
  }

  if (machine.jugPct <= 0) {
    events.push(maintenanceEvent(machine, 'jug_replaced', levelMs + 900, 0, 100))
    machine.jugPct = 100
    machine.openAlerts.delete('jug_empty')
    machine.openAlerts.delete('jug_low')
  }

  if (machine.binPct >= 100) {
    events.push(maintenanceEvent(machine, 'bin_emptied', levelMs + 900, 100, 0))
    machine.binPct = 0
    machine.bottleCount = 0
    machine.binWeightG = 0
    machine.openAlerts.delete('bin_full')
  }

  return events
}

function pickRejectionClassName(machine: Machine, reason: RejectReason | null): string {
  if (reason === 'non_pet') return machine.rng.pick(['glass_bottle', 'aluminum_can', 'plastic_cup'])
  if (reason === 'liquid_inside') return 'pet_bottle_with_liquid'
  return machine.rng.pick(['unknown_object', 'crushed_bottle', 'multiple_objects'])
}

function dueSmsEvents(machine: Machine, nowMs: number): DeviceEvent[] {
  const out: DeviceEvent[] = []
  machine.pendingSms = machine.pendingSms.filter((pending) => {
    if (pending.dueMs > nowMs) return true
    out.push({
      eventUid: uid(machine),
      type: 'sms_result',
      occurredAt: iso(pending.dueMs),
      data: {
        alert_uid: pending.alertUid,
        sms_status: pending.status,
        sms_sent_at: iso(pending.dueMs),
      },
    })
    return false
  })
  return out
}

export function tick(machine: Machine, nowMs: number): DeviceEvent[] {
  const out: DeviceEvent[] = []

  if (!machine.booted) {
    machine.booted = true
    machine.bootMs = nowMs - 42 * 60_000
    out.push(bootEvent(machine, nowMs))
  }

  while (machine.lastHeartbeatMs + HEARTBEAT_MS <= nowMs) {
    machine.lastHeartbeatMs += HEARTBEAT_MS
    out.push(heartbeatEvent(machine, machine.lastHeartbeatMs))
  }

  while (machine.nextTxnMs <= nowMs) {
    out.push(...bottleTransaction(machine, machine.nextTxnMs))
    machine.nextTxnMs += machine.rng.int(7_000, 14_000)
  }

  out.push(...dueSmsEvents(machine, nowMs))
  return out
}

export function buildBackfillBatches(
  machine: Machine,
  days: number,
  endMs: number,
  batchSize = 100,
): DeviceEvent[][] {
  const batches: DeviceEvent[][] = []
  let batch: DeviceEvent[] = []

  const push = (event: DeviceEvent) => {
    batch.push(event)
    if (batch.length >= batchSize) {
      batches.push(batch)
      batch = []
    }
  }

  const startMs = endMs - days * DAY_MS
  machine.booted = true
  machine.bootMs = startMs
  push(bootEvent(machine, startMs))

  for (let day = 0; day < days; day += 1) {
    const dayStart = manilaDayStart(startMs + day * DAY_MS)
    const openMs = dayStart + 7 * 3_600_000
    const closeMs = dayStart + 19 * 3_600_000
    let at = openMs

    while (at < closeMs && at < endMs) {
      push(heartbeatEvent(machine, at))
      const hour = manilaHour(at)
      const peak = hour === 10 || hour === 12 ? 0.42 : hour === 11 || hour === 13 ? 0.3 : 0.08

      if (machine.rng.chance(peak)) {
        bottleTransaction(machine, at + machine.rng.int(0, 40_000)).forEach(push)
      }
      at += BACKFILL_HEARTBEAT_MS
    }

    machine.lastHeartbeatMs = closeMs
  }

  if (batch.length > 0) batches.push(batch)
  return batches
}

export function buildOutageQueue(machine: Machine, minutes: number, nowMs: number): DeviceEvent[] {
  const queued: DeviceEvent[] = []
  const start = nowMs - minutes * 60_000
  let at = start

  while (at < nowMs) {
    queued.push(heartbeatEvent(machine, at))
    if (machine.rng.chance(0.12)) {
      queued.push(...bottleTransaction(machine, at + 5_000))
    }
    at += BACKFILL_HEARTBEAT_MS
  }

  return queued
}

export interface ChaosBatch {
  events: DeviceEvent[]
  expectRejected: number
  badTokenRequest: boolean
}

export function buildChaosBatch(machine: Machine, base: DeviceEvent[], nowMs: number): ChaosBatch {
  const events: DeviceEvent[] = [...base]

  events.push(...base.slice(0, 3).map((event) => ({ ...event })))

  events.push({
    eventUid: uid(machine),
    type: 'level_reading',
    occurredAt: iso(nowMs),
    data: {
      bin_level_pct: 128.5,
      jug_level_pct: -4,
      bin_bottle_count: machine.bottleCount,
      bin_weight_g: machine.binWeightG,
    },
  })

  events.push({
    eventUid: uid(machine),
    type: 'bottle_validation',
    occurredAt: iso(nowMs),
    txnId: nextTxnId(machine),
    data: {
      result: 'rejected',
      weight_g: 12.4,
      detection_class: 'unknown_object',
      detection_confidence: 0.61,
      validation_latency_ms: 940,
      credit_ml: 0,
    },
  })

  events.push({
    eventUid: uid(machine),
    type: 'temperature_selected',
    occurredAt: iso(nowMs),
    data: { temperature: 'cold' },
  })

  events.push({
    eventUid: uid(machine),
    type: 'heartbeat',
    occurredAt: iso(nowMs + 10 * 60_000),
    data: {
      uptime_s: Math.round((nowMs - machine.bootMs) / 1000) + 600,
      machine_state: 'idle',
      lockout_active: false,
      wifi_rssi_dbm: -55,
      gsm_rssi: 18,
      queue_depth: 7,
      network_latency_ms: 120,
    },
  })

  return {
    events: machine.rng.shuffle(events),
    expectRejected: 2,
    badTokenRequest: true,
  }
}

export interface LabTrialSpec {
  expected: 'accept' | 'reject_non_pet' | 'reject_liquid' | 'reject_other'
  machineAccepted: boolean
}

export function buildLabBatches(
  machine: Machine,
  count: number,
  nowMs: number,
  batchSize = 100,
): { batches: DeviceEvent[][]; specs: LabTrialSpec[] } {
  const specs: LabTrialSpec[] = []
  const batches: DeviceEvent[][] = []
  let batch: DeviceEvent[] = []

  const push = (event: DeviceEvent) => {
    batch.push(event)
    if (batch.length >= batchSize) {
      batches.push(batch)
      batch = []
    }
  }

  for (let i = 0; i < count; i += 1) {
    const expected = machine.rng.weighted<LabTrialSpec['expected']>([
      { value: 'accept', weight: 55 },
      { value: 'reject_non_pet', weight: 18 },
      { value: 'reject_liquid', weight: 15 },
      { value: 'reject_other', weight: 12 },
    ])

    const machineAccepted =
      expected === 'accept' ? machine.rng.chance(0.95) : machine.rng.chance(0.04)

    const at = nowMs - (count - i) * 60_000
    const txnId = nextTxnId(machine)
    const rejectReason: RejectReason =
      expected === 'reject_non_pet'
        ? 'non_pet'
        : expected === 'reject_liquid'
          ? 'liquid_inside'
          : expected === 'reject_other'
            ? 'other'
            : 'other'

    specs.push({ expected, machineAccepted })

    push({
      eventUid: uid(machine),
      type: 'bottle_validation',
      occurredAt: iso(at),
      txnId,
      data: {
        result: machineAccepted ? 'accepted' : 'rejected',
        reject_reason: machineAccepted ? undefined : rejectReason,
        weight_g: machine.rng.float(16, 30, 1),
        detection_class: machineAccepted ? 'pet_bottle' : pickRejectionClassName(machine, rejectReason),
        detection_confidence: machineAccepted ? machine.rng.float(0.84, 0.99, 4) : machine.rng.float(0.5, 0.9, 4),
        validation_latency_ms: machine.rng.int(600, 1_600),
        credit_ml: machineAccepted ? machine.config.credit_ml : 0,
      },
    })

    if (machineAccepted) {
      push({
        eventUid: uid(machine),
        type: 'temperature_selected',
        occurredAt: iso(at + 2_000),
        txnId,
        data: { temperature: 'room' },
      })
      push({
        eventUid: uid(machine),
        type: 'dispense_completed',
        occurredAt: iso(at + 6_000),
        txnId,
        data: {
          temperature: 'room',
          target_ml: machine.config.credit_ml,
          dispensed_ml: machine.rng.float(146, 154, 1),
          duration_ms: machine.rng.int(5_000, 8_000),
        },
      })
    }
  }

  if (batch.length > 0) batches.push(batch)
  return { batches, specs }
}
