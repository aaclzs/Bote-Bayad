import type { Device, DeviceState, MockDb, ReportedConfig } from './types'


const DB_KEY = 'bb.mock.db.v1'
export const MOCK_DEVICE_ID = 'mock-device-0001'
export const MOCK_DEVICE_CODE = 'BB-001'
export const MOCK_DEVICE_TOKEN = 'bb_dev_mock_0f8a2c4e6b8d1f3a5c7e9b0d'

export const DEFAULT_CONFIG: ReportedConfig = {
  credit_ml: 150,
  idle_choose_s: 15,
  idle_prompt_s: 10,
  container_wait_s: 20,
  jug_low_pct: 20,
  bin_full_pct: 90,
}

export const RETENTION = {
  events: 1_500,
  heartbeats: 6_000,
  levelReadings: 800,
  transactions: 3_000,
  alerts: 500,
  ingestErrors: 200,
  auditLog: 500,
} as const

function seedDevice(): Device {
  return {
    id: MOCK_DEVICE_ID,
    deviceCode: MOCK_DEVICE_CODE,
    name: 'Bote-Bayad prototype',
    location: 'PUP Parañaque',
    phase: 'lab',
    firmwareVersion: null,
    lastSeenAt: null,
    isActive: true,
    createdAt: new Date().toISOString(),
  }
}

function seedState(): DeviceState {
  return {
    deviceId: MOCK_DEVICE_ID,
    machineState: 'idle',
    lockoutActive: false,
    binLevelPct: 0,
    jugLevelPct: 100,
    binStatus: 'ok',
    jugStatus: 'ok',
    binBottleCount: 0,
    binWeightG: 0,
    jugWeightG: 8_000,
    wifiRssiDbm: null,
    gsmRssi: null,
    queueDepth: 0,
    uptimeS: 0,
    reportedConfig: null,
    levelsUpdatedAt: null,
    updatedAt: new Date().toISOString(),
  }
}

export function emptyDb(): MockDb {
  return {
    version: 0,
    devices: [seedDevice()],
    deviceStates: { [MOCK_DEVICE_ID]: seedState() },
    deviceCredentials: null,
    transactions: [],
    alerts: [],
    events: [],
    heartbeats: [],
    levelReadings: [],
    maintenanceEvents: [],
    labAlertTrials: [],
    ingestErrors: [],
    auditLog: [],
    settings: { offline_after_s: 90, heartbeat_s: 30 },
  }
}

function storage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function load(): MockDb {
  const raw = storage()?.getItem(DB_KEY)
  if (!raw) return emptyDb()
  try {
    const parsed = JSON.parse(raw) as Partial<MockDb>
    const base = emptyDb()
    return {
      ...base,
      ...parsed,
      version: parsed.version ?? 0,
      devices: parsed.devices?.length ? parsed.devices : base.devices,
      deviceStates: parsed.deviceStates ?? base.deviceStates,
      deviceCredentials: parsed.deviceCredentials ?? base.deviceCredentials,
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      transactions: parsed.transactions ?? [],
      alerts: parsed.alerts ?? [],
      events: parsed.events ?? [],
      heartbeats: parsed.heartbeats ?? [],
      levelReadings: parsed.levelReadings ?? [],
      maintenanceEvents: parsed.maintenanceEvents ?? [],
      labAlertTrials: parsed.labAlertTrials ?? [],
      ingestErrors: parsed.ingestErrors ?? [],
      auditLog: parsed.auditLog ?? [],
    }
  } catch {
    return emptyDb()
  }
}

let db: MockDb = load()
let persistTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function schedulePersist() {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    persistTimer = null
    try {
      storage()?.setItem(DB_KEY, JSON.stringify(db))
    } catch {
      db = { ...db, events: db.events.slice(-1000) }
      try {
        storage()?.setItem(DB_KEY, JSON.stringify(db))
      } catch {
      }
    }
  }, 350)
}

export const mockDb = {
  get(): MockDb {
    return db
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  mutate(mutator: (draft: MockDb) => void): void {
    mutator(db)
    db = { ...db, version: db.version + 1 }
    schedulePersist()
    listeners.forEach((listener) => listener())
  },
  replace(next: MockDb): void {
    db = { ...next, version: db.version + 1 }
    schedulePersist()
    listeners.forEach((listener) => listener())
  },
  reset(): void {
    storage()?.removeItem(DB_KEY)
    db = emptyDb()
    schedulePersist()
    listeners.forEach((listener) => listener())
  },
  flush(): void {
    if (persistTimer) clearTimeout(persistTimer)
    persistTimer = null
    try {
      storage()?.setItem(DB_KEY, JSON.stringify(db))
    } catch {
    }
  },
}

export function getDevice(): Device {
  return db.devices[0] ?? seedDevice()
}

export function getDeviceState(): DeviceState {
  return db.deviceStates[MOCK_DEVICE_ID] ?? seedState()
}

export function checkDeviceToken(token: string | null | undefined): boolean {
  return token === MOCK_DEVICE_TOKEN
}

export function nextId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
}

export function trimInPlace<T>(array: T[], limit: number): void {
  if (array.length > limit) array.splice(0, array.length - limit)
}
