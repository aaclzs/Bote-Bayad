import { mockAdmin } from '@/lib/env'


const SESSION_KEY = 'bb.auth.session.v1'
const CREDENTIALS_KEY = 'bb.auth.credentials.v1'
const RECOVERY_KEY = 'bb.auth.recovery.v1'
const SIGN_OUT_REASON_KEY = 'bb.auth.signed-out-reason.v1'

export type SignOutReason = 'manual' | 'inactivity' | 'expired'

export interface AuthSession {
  userId: string
  email: string
  fullName: string
  role: 'admin'
  isActive: boolean
  signedInAt: number
  lastActiveAt: number
}

interface MockCredentials {
  email: string
  fullName: string
  passwordHash: string
  role: 'admin'
  isActive: boolean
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

export function readCredentials(): MockCredentials {
  const store = storage()
  const existing = safeParse<MockCredentials>(store?.getItem(CREDENTIALS_KEY) ?? null)
  if (existing?.email && existing.version === CREDENTIALS_VERSION) return existing

  const seeded: MockCredentials = {
    email: mockAdmin.email.toLowerCase(),
    fullName: mockAdmin.fullName,
    passwordHash: hashPassword(mockAdmin.password),
    role: 'admin',
    isActive: true,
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

export function setPassword(nextPassword: string): void {
  const credentials = readCredentials()
  writeCredentials({ ...credentials, passwordHash: hashPassword(nextPassword), version: CREDENTIALS_VERSION })
}

export function readSession(): AuthSession | null {
  const session = safeParse<AuthSession>(storage()?.getItem(SESSION_KEY) ?? null)
  if (!session) return null

  const credentials = readCredentials()
  if (credentials.email === session.email) {
    session.fullName = credentials.fullName
  }

  if (!session.isActive || session.role !== 'admin') return session
  if (Date.now() - session.lastActiveAt > INACTIVITY_TIMEOUT_MS) {
    clearSession('inactivity')
    return null
  }
  return session
}

export function writeSession(session: AuthSession): void {
  storage()?.setItem(SESSION_KEY, JSON.stringify(session))
}

export function touchSession(): AuthSession | null {
  const session = safeParse<AuthSession>(storage()?.getItem(SESSION_KEY) ?? null)
  if (!session) return null
  const next = { ...session, lastActiveAt: Date.now() }
  writeSession(next)
  return next
}

export function clearSession(reason?: SignOutReason): void {
  const store = storage()
  store?.removeItem(SESSION_KEY)
  if (reason) store?.setItem(SIGN_OUT_REASON_KEY, reason)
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
  return {
    userId: 'mock-admin-0001',
    email: credentials.email === email.trim().toLowerCase() ? credentials.email : email.trim().toLowerCase(),
    fullName: credentials.fullName,
    role: 'admin',
    isActive: credentials.isActive,
    signedInAt: Date.now(),
    lastActiveAt: Date.now(),
  }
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
    if (event.key === null || event.key === SESSION_KEY) onChange()
  }
  window.addEventListener('storage', handler)
  return () => window.removeEventListener('storage', handler)
}

export const authKeys = { SESSION_KEY, CREDENTIALS_KEY, RECOVERY_KEY } as const
