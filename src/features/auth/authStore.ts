import { mockAdmin } from '@/lib/env'

import { PASSWORD_LENGTH_ERROR, isPasswordLengthValid } from './passwordPolicy'

const SESSION_KEY = 'bb.auth.session.v1'
const SESSIONS_KEY = 'bb.auth.sessions.v1'
const TAB_ID_KEY = 'bb.auth.tab.v1'
const CREDENTIALS_KEY = 'bb.auth.credentials.v1'
const RECOVERY_KEY = 'bb.auth.recovery.v1'
const SIGN_OUT_REASON_KEY = 'bb.auth.signed-out-reason.v1'

export type SignOutReason = 'manual' | 'inactivity' | 'expired'

export interface AuthSession {
  sessionId: string
  userId: string
  email: string
  fullName: string
  avatarUrl: string | null
  role: 'admin'
  isActive: boolean
  signedInAt: number
  lastActiveAt: number
  lastLoginAt: number
  passwordChangedAt: number | null
}

export interface ActiveSession {
  id: string
  email: string
  createdAt: number
  lastActiveAt: number
  deviceLabel: string
}

interface MockCredentials {
  email: string
  fullName: string
  passwordHash: string
  role: 'admin'
  isActive: boolean
  avatarUrl: string | null
  lastLoginAt: number | null
  passwordChangedAt: number | null
  version: number
}

const CREDENTIALS_VERSION = 4

interface RecoveryToken {
  token: string
  email: string
  expiresAt: number
}

export const INACTIVITY_TIMEOUT_MS = 30 * 60_000

export function hashPassword(password: string): string {
  let hash = 0x811c9dc5
  const input = `bb-mock::${password}`
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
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

function sessionStorageSafe(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

function tabId(): string {
  const store = sessionStorageSafe()
  const existing = store?.getItem(TAB_ID_KEY)
  if (existing) return existing
  const next = newSessionId()
  store?.setItem(TAB_ID_KEY, next)
  return next
}

function currentSessionKey(): string {
  return `${SESSION_KEY}.${tabId()}`
}

function newSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function describeDevice(): string {
  if (typeof navigator === 'undefined') return 'Unknown device'
  const userAgent = navigator.userAgent
  const browser = userAgent.includes('Edg/')
    ? 'Edge'
    : userAgent.includes('Chrome/')
      ? 'Chrome'
      : userAgent.includes('Firefox/')
        ? 'Firefox'
        : userAgent.includes('Safari/')
          ? 'Safari'
          : 'Browser'
  const system = userAgent.includes('Windows')
    ? 'Windows'
    : userAgent.includes('Mac')
      ? 'macOS'
      : userAgent.includes('Android')
        ? 'Android'
        : userAgent.includes('iPhone')
          ? 'iOS'
          : userAgent.includes('Linux')
            ? 'Linux'
            : 'Unknown OS'
  return `${browser} on ${system}`
}

function readSessionsRaw(): ActiveSession[] {
  const parsed = safeParse<ActiveSession[]>(storage()?.getItem(SESSIONS_KEY) ?? null)
  if (!Array.isArray(parsed)) return []
  return parsed.filter(
    (row) =>
      row &&
      typeof row.id === 'string' &&
      typeof row.email === 'string' &&
      typeof row.createdAt === 'number' &&
      typeof row.lastActiveAt === 'number' &&
      typeof row.deviceLabel === 'string',
  )
}

function writeSessions(rows: ActiveSession[]): void {
  storage()?.setItem(SESSIONS_KEY, JSON.stringify(rows))
}

export function readActiveSessions(): ActiveSession[] {
  const now = Date.now()
  const rows = readSessionsRaw()
  const active = rows.filter((row) => now - row.lastActiveAt <= INACTIVITY_TIMEOUT_MS)
  if (active.length !== rows.length) writeSessions(active)
  return active.sort((a, b) => b.lastActiveAt - a.lastActiveAt)
}

function registerSession(session: AuthSession, createdAt = session.signedInAt): void {
  const rows = readActiveSessions().filter((row) => row.id !== session.sessionId)
  rows.unshift({
    id: session.sessionId,
    email: session.email,
    createdAt,
    lastActiveAt: session.lastActiveAt,
    deviceLabel: describeDevice(),
  })
  writeSessions(rows.slice(0, 10))
}

function isSessionActive(sessionId: string): boolean {
  return readActiveSessions().some((row) => row.id === sessionId)
}

export function readCredentials(): MockCredentials {
  const store = storage()
  const existing = safeParse<Partial<MockCredentials>>(store?.getItem(CREDENTIALS_KEY) ?? null)
  if (existing?.email && existing.version === CREDENTIALS_VERSION) {
    return {
      email: existing.email,
      fullName: existing.fullName ?? mockAdmin.fullName,
      passwordHash: existing.passwordHash ?? hashPassword(mockAdmin.password),
      role: 'admin',
      isActive: existing.isActive ?? true,
      avatarUrl: existing.avatarUrl ?? null,
      lastLoginAt: existing.lastLoginAt ?? null,
      passwordChangedAt: existing.passwordChangedAt ?? null,
      version: CREDENTIALS_VERSION,
    }
  }

  const seeded: MockCredentials = {
    email: mockAdmin.email.toLowerCase(),
    fullName: mockAdmin.fullName,
    passwordHash: hashPassword(mockAdmin.password),
    role: 'admin',
    isActive: true,
    avatarUrl: null,
    lastLoginAt: null,
    passwordChangedAt: null,
    version: CREDENTIALS_VERSION,
  }
  store?.setItem(CREDENTIALS_KEY, JSON.stringify(seeded))
  return seeded
}

function writeCredentials(credentials: MockCredentials): void {
  storage()?.setItem(CREDENTIALS_KEY, JSON.stringify(credentials))
}

export function verifyPassword(email: string, password: string): boolean {
  const credentials = readCredentials()
  return (
    credentials.email === email.trim().toLowerCase() &&
    credentials.passwordHash === hashPassword(password)
  )
}

export function setPassword(nextPassword: string): number {
  if (!isPasswordLengthValid(nextPassword)) {
    throw new Error(PASSWORD_LENGTH_ERROR)
  }

  const credentials = readCredentials()
  const changedAt = Date.now()
  writeCredentials({
    ...credentials,
    passwordHash: hashPassword(nextPassword),
    passwordChangedAt: changedAt,
  })

  const session = safeParse<AuthSession>(storage()?.getItem(currentSessionKey()) ?? null)
  if (session) writeSession({ ...session, passwordChangedAt: changedAt })
  return changedAt
}

export function setAvatar(dataUrl: string | null): void {
  const credentials = readCredentials()
  writeCredentials({ ...credentials, avatarUrl: dataUrl })

  const session = safeParse<AuthSession>(storage()?.getItem(currentSessionKey()) ?? null)
  if (session) writeSession({ ...session, avatarUrl: dataUrl })
}

export function setFullName(fullName: string): void {
  const credentials = readCredentials()
  writeCredentials({ ...credentials, fullName })

  const session = safeParse<AuthSession>(storage()?.getItem(currentSessionKey()) ?? null)
  if (session) writeSession({ ...session, fullName })
}

export function readSession(): AuthSession | null {
  const store = storage()
  const key = currentSessionKey()
  let raw = store?.getItem(key) ?? null
  if (!raw) {
    const legacy = store?.getItem(SESSION_KEY) ?? null
    if (legacy) {
      store?.setItem(key, legacy)
      store?.removeItem(SESSION_KEY)
      raw = legacy
    }
  }

  const parsed = safeParse<Partial<AuthSession>>(raw)
  if (!parsed?.email) return null

  const credentials = readCredentials()
  const now = Date.now()
  const session: AuthSession = {
    sessionId: parsed.sessionId ?? newSessionId(),
    userId: parsed.userId ?? 'mock-admin-0001',
    email: parsed.email,
    fullName: credentials.fullName,
    avatarUrl: credentials.avatarUrl,
    role: 'admin',
    isActive: parsed.isActive ?? true,
    signedInAt: parsed.signedInAt ?? now,
    lastActiveAt: parsed.lastActiveAt ?? now,
    lastLoginAt: parsed.lastLoginAt ?? parsed.signedInAt ?? now,
    passwordChangedAt: credentials.passwordChangedAt,
  }

  const needsWrite =
    !parsed.sessionId ||
    parsed.fullName !== session.fullName ||
    parsed.avatarUrl !== session.avatarUrl ||
    parsed.passwordChangedAt !== session.passwordChangedAt

  if (needsWrite) writeSession(session)
  if (!parsed.sessionId) registerSession(session)

  if (!session.isActive || session.role !== 'admin') return session
  if (now - session.lastActiveAt > INACTIVITY_TIMEOUT_MS) {
    clearSession('inactivity')
    return null
  }
  if (!isSessionActive(session.sessionId)) {
    clearSession('expired')
    return null
  }
  return session
}

export function writeSession(session: AuthSession): void {
  storage()?.setItem(currentSessionKey(), JSON.stringify(session))
}

export function touchSession(): AuthSession | null {
  const session = safeParse<AuthSession>(storage()?.getItem(currentSessionKey()) ?? null)
  if (!session) return null
  const next = { ...session, lastActiveAt: Date.now() }
  writeSession(next)

  const rows = readActiveSessions().map((row) =>
    row.id === next.sessionId ? { ...row, lastActiveAt: next.lastActiveAt } : row,
  )
  writeSessions(rows)
  return next
}

export function clearSession(reason?: SignOutReason): void {
  const store = storage()
  const key = currentSessionKey()
  const session = safeParse<AuthSession>(store?.getItem(key) ?? null)
  if (session?.sessionId) {
    writeSessions(readActiveSessions().filter((row) => row.id !== session.sessionId))
  }
  store?.removeItem(key)
  store?.removeItem(SESSION_KEY)
  if (reason) store?.setItem(SIGN_OUT_REASON_KEY, reason)
}

export function clearOtherSessions(currentSessionId: string): number {
  const rows = readActiveSessions()
  const remaining = rows.filter((row) => row.id === currentSessionId)
  writeSessions(remaining)
  return rows.length - remaining.length
}

export function readSignOutReason(): SignOutReason | null {
  const store = storage()
  return (store?.getItem(SIGN_OUT_REASON_KEY) as SignOutReason | null) ?? null
}

export function clearSignOutReason(): void {
  storage()?.removeItem(SIGN_OUT_REASON_KEY)
}

export function createSession(email: string): AuthSession {
  const credentials = readCredentials()
  const now = Date.now()
  const session: AuthSession = {
    sessionId: newSessionId(),
    userId: 'mock-admin-0001',
    email: credentials.email === email.trim().toLowerCase() ? credentials.email : email.trim().toLowerCase(),
    fullName: credentials.fullName,
    avatarUrl: credentials.avatarUrl,
    role: 'admin',
    isActive: credentials.isActive,
    signedInAt: now,
    lastActiveAt: now,
    lastLoginAt: now,
    passwordChangedAt: credentials.passwordChangedAt,
  }

  writeCredentials({ ...credentials, lastLoginAt: now })
  writeSession(session)
  registerSession(session)
  return session
}

export function issueRecoveryToken(email: string): string {
  const token = Array.from({ length: 12 }, () =>
    Math.floor(Math.random() * 256).toString(16).padStart(2, '0'),
  ).join('')
  const payload: RecoveryToken = {
    token,
    email: email.trim().toLowerCase(),
    expiresAt: Date.now() + 30 * 60_000,
  }
  storage()?.setItem(RECOVERY_KEY, JSON.stringify(payload))
  return token
}

export function consumeRecoveryToken(token: string): { ok: boolean; email?: string } {
  const payload = safeParse<RecoveryToken>(storage()?.getItem(RECOVERY_KEY) ?? null)
  if (!payload || payload.token !== token) return { ok: false }
  if (payload.expiresAt < Date.now()) {
    storage()?.removeItem(RECOVERY_KEY)
    return { ok: false }
  }
  storage()?.removeItem(RECOVERY_KEY)
  return { ok: true, email: payload.email }
}

export function subscribeToStorage(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === SESSIONS_KEY ||
      event.key === CREDENTIALS_KEY
    ) {
      onChange()
    }
  }
  window.addEventListener('storage', handler)
  return () => window.removeEventListener('storage', handler)
}

export const authKeys = {
  SESSION_KEY,
  SESSIONS_KEY,
  CREDENTIALS_KEY,
  RECOVERY_KEY,
} as const
