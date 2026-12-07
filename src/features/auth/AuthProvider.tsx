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

import { env, isMockMode } from '@/lib/env'

import {
  clearOtherSessions,
  clearSession,
  createSession,
  readActiveSessions,
  readCredentials,
  readSession,
  setAvatar,
  setFullName,
  setPassword,
  subscribeToStorage,
  touchSession,
  verifyPassword,
  writeSession,
  type ActiveSession,
  type AuthSession,
  type SignOutReason,
} from './authStore'
import { PASSWORD_LENGTH_ERROR, isPasswordLengthValid } from './passwordPolicy'

export type AuthStatus = 'signed_out' | 'signed_in'
export type AuthActionResult = { ok: true } | { ok: false; error: string }

export interface AuthContextValue {
  status: AuthStatus
  session: AuthSession | null
  sessions: ActiveSession[]
  isAdmin: boolean
  isMock: boolean
  inactivityTimeoutMin: number
  signIn: (email: string, password: string) => Promise<AuthActionResult>
  signOut: (reason?: SignOutReason) => void
  signOutOtherSessions: () => number
  saveAvatar: (dataUrl: string) => Promise<AuthActionResult>
  removeAvatar: () => Promise<AuthActionResult>
  saveProfileName: (firstName: string, lastName: string) => Promise<AuthActionResult>
  changePassword: (currentPassword: string, nextPassword: string) => Promise<AuthActionResult>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const ACTIVITY_THROTTLE_MS = 15_000
const CHECK_INTERVAL_MS = 15_000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => readSession())
  const [sessions, setSessions] = useState<ActiveSession[]>(() => readActiveSessions())
  const lastTouchRef = useRef<number>(session?.lastActiveAt ?? 0)

  const signOut = useCallback((reason: SignOutReason = 'manual') => {
    clearSession(reason)
    setSession(null)
    setSessions(readActiveSessions())
  }, [])

  const signOutOtherSessions = useCallback(() => {
    if (!session) return 0
    const removed = clearOtherSessions(session.sessionId)
    setSessions(readActiveSessions())
    return removed
  }, [session])

  const saveAvatar = useCallback<AuthContextValue['saveAvatar']>(async (dataUrl) => {
    if (!dataUrl.startsWith('data:image/')) {
      return { ok: false, error: 'That image could not be saved.' }
    }

    try {
      setAvatar(dataUrl)
      const next = readSession()
      if (!next) return { ok: false, error: 'Your session has expired. Sign in again.' }
      setSession(next)
      return { ok: true }
    } catch {
      return {
        ok: false,
        error: 'The profile photo could not be saved. Try a smaller image.',
      }
    }
  }, [])

  const removeAvatar = useCallback<AuthContextValue['removeAvatar']>(async () => {
    try {
      setAvatar(null)
      const next = readSession()
      if (!next) return { ok: false, error: 'Your session has expired. Sign in again.' }
      setSession(next)
      return { ok: true }
    } catch {
      return { ok: false, error: 'The profile photo could not be removed. Try again.' }
    }
  }, [])

  const saveProfileName = useCallback<AuthContextValue['saveProfileName']>(
    async (firstName, lastName) => {
      const first = firstName.trim()
      const last = lastName.trim()
      if (!first) return { ok: false, error: 'First name is required.' }
      if (!last) return { ok: false, error: 'Last name is required.' }
      if (first.length > 60 || last.length > 60) {
        return { ok: false, error: 'Each name must be 60 characters or fewer.' }
      }

      try {
        setFullName(`${first} ${last}`)
        const next = readSession()
        if (!next) return { ok: false, error: 'Your session has expired. Sign in again.' }
        setSession(next)
        return { ok: true }
      } catch {
        return { ok: false, error: 'Your profile could not be saved. Try again.' }
      }
    },
    [],
  )

  const signIn = useCallback<AuthContextValue['signIn']>(async (email, password) => {
    await new Promise((resolve) => setTimeout(resolve, 350))

    if (!isMockMode) {
      return {
        ok: false,
        error: 'Supabase authentication is enabled in a later phase. Set VITE_DATA_MODE=mock.',
      }
    }

    if (!verifyPassword(email, password)) {
      return { ok: false, error: 'Incorrect email or password.' }
    }

    const next = createSession(email)
    writeSession(next)
    lastTouchRef.current = next.lastActiveAt
    setSession(next)
    setSessions(readActiveSessions())
    return { ok: true }
  }, [])

  const changePassword = useCallback<AuthContextValue['changePassword']>(
    async (currentPassword, nextPassword) => {
      if (!isMockMode) {
        return { ok: false, error: 'Password changes use Supabase Auth in a later phase.' }
      }
      const credentials = readCredentials()
      if (!verifyPassword(credentials.email, currentPassword)) {
        return { ok: false, error: 'Your current password is incorrect.' }
      }
      if (!isPasswordLengthValid(nextPassword)) {
        return { ok: false, error: PASSWORD_LENGTH_ERROR }
      }

      try {
        setPassword(nextPassword)
        const next = readSession()
        if (!next) return { ok: false, error: 'Your session has expired. Sign in again.' }
        setSession(next)
        return { ok: true }
      } catch {
        return { ok: false, error: 'Your password could not be saved. Try again.' }
      }
    },
    [],
  )

  useEffect(() => {
    if (!session) return

    const recordActivity = () => {
      const now = Date.now()
      if (now - lastTouchRef.current < ACTIVITY_THROTTLE_MS) return
      lastTouchRef.current = now
      touchSession()
    }

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'wheel', 'touchstart']
    events.forEach((event) => window.addEventListener(event, recordActivity, { passive: true }))

    const timer = window.setInterval(() => {
      const current = readSession()
      setSessions(readActiveSessions())
      if (current) {
        setSession((previous) =>
          previous && previous.lastActiveAt === current.lastActiveAt ? previous : current,
        )
        return
      }
      setSession(null)
    }, CHECK_INTERVAL_MS)

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return
      if (!readSession()) {
        setSession(null)
        setSessions(readActiveSessions())
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      events.forEach((event) => window.removeEventListener(event, recordActivity))
      document.removeEventListener('visibilitychange', onVisibility)
      window.clearInterval(timer)
    }
  }, [session])

  useEffect(() => {
    return subscribeToStorage(() => {
      setSession(readSession())
      setSessions(readActiveSessions())
    })
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status: session ? 'signed_in' : 'signed_out',
      session,
      sessions,
      isAdmin: Boolean(session?.role === 'admin' && session.isActive),
      isMock: isMockMode,
      inactivityTimeoutMin: env.inactivityTimeoutMin,
      signIn,
      signOut,
      signOutOtherSessions,
      saveAvatar,
      removeAvatar,
      saveProfileName,
      changePassword,
    }),
    [
      session,
      sessions,
      signIn,
      signOut,
      signOutOtherSessions,
      saveAvatar,
      removeAvatar,
      saveProfileName,
      changePassword,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}
