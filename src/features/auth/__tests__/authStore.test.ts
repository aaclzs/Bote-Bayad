import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearOtherSessions,
  clearSession,
  createSession,
  readActiveSessions,
  readSession,
  setAvatar,
  setFullName,
  setPassword,
  verifyPassword,
} from '../authStore'

function createStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => {
      map.delete(key)
    },
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

describe('mock account activity', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      localStorage: createStorage(),
      sessionStorage: createStorage(),
    })
    vi.stubGlobal('navigator', { userAgent: 'Vitest Chrome on Windows' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('records a login and an active session', () => {
    expect(readSession()).toBeNull()
    const session = createSession('admin@gmail.com')
    const stored = readSession()

    expect(stored?.sessionId).toBe(session.sessionId)
    expect(stored?.lastLoginAt).toBe(session.signedInAt)
    expect(stored?.avatarUrl).toBeNull()
    expect(stored?.passwordChangedAt).toBeNull()
    expect(readActiveSessions()).toHaveLength(1)
    expect(readActiveSessions()[0].id).toBe(session.sessionId)
  })

  it('updates the avatar and password change time on the current session', () => {
    createSession('admin@gmail.com')
    const avatar = 'data:image/png;base64,AAAA'
    setAvatar(avatar)
    const changedAt = setPassword('a-new-password-123')
    const stored = readSession()

    expect(stored?.avatarUrl).toBe(avatar)
    expect(stored?.passwordChangedAt).toBe(changedAt)
    expect(stored?.lastLoginAt).toBeGreaterThan(0)
  })

  it('rejects a password shorter than eight characters in the store', () => {
    createSession('admin@gmail.com')
    expect(() => setPassword('1234567')).toThrow('Use at least 8 characters.')
    expect(verifyPassword('admin@gmail.com', '1234567')).toBe(false)
  })

  it('persists the profile name, photo and an eight-character password across re-login', () => {
    createSession('admin@gmail.com')
    const avatar = 'data:image/webp;base64,AAAA'
    setFullName('Maria Santos')
    setAvatar(avatar)
    setPassword('12345678')

    expect(readSession()?.fullName).toBe('Maria Santos')
    expect(readSession()?.avatarUrl).toBe(avatar)

    clearSession()
    expect(readSession()).toBeNull()

    createSession('admin@gmail.com')
    const stored = readSession()
    expect(stored?.fullName).toBe('Maria Santos')
    expect(stored?.avatarUrl).toBe(avatar)
    expect(stored?.passwordChangedAt).toBeGreaterThan(0)
    expect(verifyPassword('admin@gmail.com', '12345678')).toBe(true)
  })

  it('signs out other sessions without removing the current one', () => {
    const first = createSession('admin@gmail.com')
    const second = createSession('admin@gmail.com')
    expect(readActiveSessions()).toHaveLength(2)

    const removed = clearOtherSessions(second.sessionId)
    const remaining = readActiveSessions()

    expect(removed).toBe(1)
    expect(remaining).toHaveLength(1)
    expect(remaining[0].id).toBe(second.sessionId)
    expect(remaining.some((row) => row.id === first.sessionId)).toBe(false)

    clearSession()
    expect(readActiveSessions()).toHaveLength(0)
    expect(readSession()).toBeNull()
  })
})
