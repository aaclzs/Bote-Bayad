import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { isMockMode } from '@/lib/env'
import { mockIngest } from '@/lib/mock/ingest'
import { markOfflineDevices } from '@/lib/mock/offline'
import { MOCK_DEVICE_CODE, MOCK_DEVICE_ID, MOCK_DEVICE_TOKEN, mockDb } from '@/lib/mock/store'
import type { DeviceEvent, IngestResult } from '@/lib/mock/types'
import {
  buildBackfillBatches,
  buildChaosBatch,
  buildLabBatches,
  buildOutageQueue,
  createMachine,
  tick,
  type Machine,
} from '@/lib/sim/machine'


const RUNNING_KEY = 'bb.sim.running.v1'
const SEED = 20261110
const MAX_BATCH = 100

export interface SimulatorLogEntry {
  id: string
  at: string
  mode: string
  accepted: number
  duplicates: number
  rejected: number
  note?: string
  status?: number
}

export interface SimulatorContextValue {
  enabled: boolean
  running: boolean
  seeding: boolean
  busy: string | null
  outageSecondsLeft: number | null
  lastBatch: SimulatorLogEntry | null
  log: SimulatorLogEntry[]
  start: () => void
  stop: () => void
  backfill: (days: number) => Promise<void>
  runOutage: (minutes: number) => Promise<void>
  runChaos: () => Promise<void>
  runLab: (count: number) => Promise<void>
  autoLabel: (limit: number) => void
  resetData: () => void
}

const SimulatorContext = createContext<SimulatorContextValue | null>(null)

function maxSuffix(values: Array<string | null | undefined>, pattern: RegExp): number {
  let max = 0
  for (const value of values) {
    if (!value) continue
    const match = pattern.exec(value)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return max
}

function createMachineFromDb(phase: 'lab' | 'pilot' = 'lab'): Machine {
  const db = mockDb.get()
  const machine = createMachine({ deviceCode: MOCK_DEVICE_CODE, phase, seed: SEED })
  machine.seq = maxSuffix(
    db.events.map((event) => event.eventUid),
    new RegExp(`^${MOCK_DEVICE_CODE}-(\\d+)$`),
  )
  machine.txnSeq = maxSuffix(
    db.transactions.map((txn) => txn.txnId),
    new RegExp(`^${MOCK_DEVICE_CODE}-T(\\d+)$`),
  )
  machine.booted = true
  machine.bootMs = Date.now() - 42 * 60_000
  machine.lastHeartbeatMs = Date.now() - 10_000
  machine.nextTxnMs = Date.now() + 3_000
  return machine
}

function slice(events: DeviceEvent[], size: number): DeviceEvent[][] {
  const batches: DeviceEvent[][] = []
  for (let i = 0; i < events.length; i += size) batches.push(events.slice(i, i + size))
  return batches
}

export function SimulatorProvider({ children }: { children: ReactNode }) {
  const enabled = isMockMode
  const machineRef = useRef<Machine | null>(null)
  const liveTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const offlineTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const unmounted = useRef(false)

  const [running, setRunning] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [outageSecondsLeft, setOutageSecondsLeft] = useState<number | null>(null)
  const [log, setLog] = useState<SimulatorLogEntry[]>([])
  const [lastBatch, setLastBatch] = useState<SimulatorLogEntry | null>(null)

  const machine = useCallback((): Machine => {
    machineRef.current ??= createMachineFromDb()
    return machineRef.current
  }, [])

  const record = useCallback((entry: Omit<SimulatorLogEntry, 'id' | 'at'>) => {
    const full: SimulatorLogEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      at: new Date().toISOString(),
    }
    setLastBatch(full)
    setLog((previous) => [full, ...previous].slice(0, 12))
    return full
  }, [])

  const send = useCallback(
    (events: DeviceEvent[], mode: string, token: string = MOCK_DEVICE_TOKEN): IngestResult => {
      let result: IngestResult = {
        status: 200,
        accepted: [],
        duplicates: [],
        rejected: [],
      }

      mockDb.mutate((draft) => {
        result = mockIngest(draft, { device_code: MOCK_DEVICE_CODE, events }, token)
      })

      record({
        mode,
        accepted: result.accepted.length,
        duplicates: result.duplicates.length,
        rejected: result.rejected.length,
        status: result.status,
        note: result.status === 401 ? 'Rejected: bad device token (expected 401)' : undefined,
      })

      return result
    },
    [record],
  )

  const sendAll = useCallback(
    (events: DeviceEvent[], mode: string) => {
      let accepted = 0
      let duplicates = 0
      let rejected = 0
      for (const batch of slice(events, MAX_BATCH)) {
        const result = send(batch, mode)
        accepted += result.accepted.length
        duplicates += result.duplicates.length
        rejected += result.rejected.length
      }
      return { accepted, duplicates, rejected }
    },
    [send],
  )

  const stop = useCallback(() => {
    if (liveTimer.current) clearInterval(liveTimer.current)
    liveTimer.current = null
    setRunning(false)
    try {
      localStorage.setItem(RUNNING_KEY, 'false')
    } catch {
    }
  }, [])

  const start = useCallback(() => {
    if (liveTimer.current) return
    setRunning(true)
    try {
      localStorage.setItem(RUNNING_KEY, 'true')
    } catch {
    }

    liveTimer.current = setInterval(() => {
      const events = tick(machine(), Date.now())
      if (events.length > 0) sendAll(events, 'live')
    }, 1_000)
  }, [machine, sendAll])

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    unmounted.current = false

    const db = mockDb.get()
    const hasHistory = db.heartbeats.length > 0

    if (!hasHistory) {
      setSeeding(true)
      const batches = buildBackfillBatches(machine(), 7, Date.now())
      batches.forEach((batch) => send(batch, 'backfill'))
      mockDb.flush()
      setSeeding(false)
    }

    let shouldRun = true
    try {
      shouldRun = localStorage.getItem(RUNNING_KEY) !== 'false'
    } catch {
    }
    if (shouldRun) start()

    offlineTimer.current = setInterval(() => {
      mockDb.mutate((draft) => {
        markOfflineDevices(draft)
      })
    }, 5_000)

    return () => {
      unmounted.current = true
      if (liveTimer.current) clearInterval(liveTimer.current)
      if (offlineTimer.current) clearInterval(offlineTimer.current)
      liveTimer.current = null
      offlineTimer.current = null
    }
  }, [enabled])

  const backfill = useCallback(
    async (days: number) => {
      setBusy(`backfilling ${days} days`)
      await new Promise((resolve) => setTimeout(resolve, 30))
      const batches = buildBackfillBatches(machine(), days, Date.now())
      batches.forEach((batch) => send(batch, 'backfill'))
      mockDb.flush()
      setBusy(null)
    },
    [machine, send],
  )

  const runOutage = useCallback(
    async (minutes: number) => {
      setBusy('outage')
      stop()

      const queued = buildOutageQueue(machine(), minutes, Date.now())
      record({
        mode: 'outage',
        accepted: 0,
        duplicates: 0,
        rejected: 0,
        note: `${queued.length} events queued locally; nothing sent yet`,
      })

      const seconds = Math.min(95, Math.max(20, minutes * 6))
      for (let remaining = seconds; remaining > 0; remaining -= 1) {
        if (unmounted.current) return
        setOutageSecondsLeft(remaining)
        await new Promise((resolve) => setTimeout(resolve, 1_000))
      }
      setOutageSecondsLeft(null)

      const totals = sendAll(queued, 'outage flush')
      record({
        mode: 'outage flush',
        accepted: totals.accepted,
        duplicates: totals.duplicates,
        rejected: totals.rejected,
        note: 'Queued events delivered late; last seen moved forward',
      })

      setBusy(null)
      start()
    },
    [machine, record, sendAll, start, stop],
  )

  const runChaos = useCallback(async () => {
    setBusy('chaos')
    await new Promise((resolve) => setTimeout(resolve, 30))

    const now = Date.now()
    const base = tick(machine(), now)
    const chaos = buildChaosBatch(machine(), base, now)

    send(chaos.events, 'chaos token', 'bb_dev_invalid_token')
    sendAll(chaos.events, 'chaos')
    sendAll(chaos.events, 'chaos replay')

    setBusy(null)
  }, [machine, send, sendAll])

  const runLab = useCallback(
    async (count: number) => {
      setBusy('lab trials')
      await new Promise((resolve) => setTimeout(resolve, 30))
      const { batches } = buildLabBatches(machine(), count, Date.now())
      batches.forEach((batch) => send(batch, 'lab'))
      setBusy(null)
    },
    [machine, send],
  )

  const autoLabel = useCallback((limit: number) => {
    mockDb.mutate((draft) => {
      const pending = draft.transactions
        .filter((txn) => txn.deviceId === MOCK_DEVICE_ID && !txn.labelledAt)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, limit)

      for (const txn of pending) {
        const expected =
          txn.validationResult === 'accepted'
            ? 'accept'
            : txn.rejectReason === 'non_pet'
              ? 'reject_non_pet'
              : txn.rejectReason === 'liquid_inside'
                ? 'reject_liquid'
                : 'reject_other'

        txn.expectedOutcome = expected
        txn.measuredMl = txn.dispensedMl ? Math.round((txn.dispensedMl + (Math.random() * 6 - 3)) * 10) / 10 : null
        txn.labNote = 'Demo auto-label (simulator), not a measured trial'
        txn.labelledBy = 'mock-admin-0001'
        txn.labelledAt = new Date().toISOString()
      }
    })
  }, [])

  const resetData = useCallback(() => {
    stop()
    setOutageSecondsLeft(null)
    setLog([])
    setLastBatch(null)
    machineRef.current = null
    mockDb.reset()
    start()
  }, [start, stop])

  const value = useMemo<SimulatorContextValue>(
    () => ({
      enabled,
      running,
      seeding,
      busy,
      outageSecondsLeft,
      lastBatch,
      log,
      start,
      stop,
      backfill,
      runOutage,
      runChaos,
      runLab,
      autoLabel,
      resetData,
    }),
    [
      enabled,
      running,
      seeding,
      busy,
      outageSecondsLeft,
      lastBatch,
      log,
      start,
      stop,
      backfill,
      runOutage,
      runChaos,
      runLab,
      autoLabel,
      resetData,
    ],
  )

  return <SimulatorContext.Provider value={value}>{children}</SimulatorContext.Provider>
}

export function useSimulator(): SimulatorContextValue {
  const context = useContext(SimulatorContext)
  if (!context) throw new Error('useSimulator must be used inside <SimulatorProvider>')
  return context
}
