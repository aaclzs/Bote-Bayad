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
  clearSession,
  createSession,
  readCredentials,
  readSession,
  setPassword,
  subscribeToStorage,
  touchSession,
  verifyPassword,
  writeSession,
  type AuthSession,
  type SignOutReason,
} from './authStore'

export type AuthStatus = 'signed_out' | 'signed_in'

export interface AuthContextValue {
  status: AuthStatus
  session: AuthSession | null
  isAdmin: boolean
  isMock: boolean
  inactivityTimeoutMin: number
  signIn: (email: string, password: string) => Promise<{ ok: true } | { ok: false; error: string }>
  signOut: (reason?: SignOutReason) => void
  changePassword: (
    currentPassword: string,
    nextPassword: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const ACTIVITY_THROTTLE_MS = 15_000
const CHECK_INTERVAL_MS = 15_000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => readSession())
  const lastTouchRef = useRef<number>(session?.lastActiveAt ?? 0)

  const signOut = useCallback((reason: SignOutReason = 'manual') => {
    clearSession(reason)
    setSession(null)
  }, [])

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
      if (nextPassword.length < 12) {
        return { ok: false, error: 'Use at least 12 characters.' }
      }
      setPassword(nextPassword)
      return { ok: true }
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
      if (current) {
        setSession((previous) =>
          previous && previous.lastActiveAt === current.lastActiveAt ? previous : current,
        )
        return
      }
      signOut('inactivity')
    }, CHECK_INTERVAL_MS)

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return
      if (!readSession()) signOut('inactivity')
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      events.forEach((event) => window.removeEventListener(event, recordActivity))
      document.removeEventListener('visibilitychange', onVisibility)
      window.clearInterval(timer)
    }
  }, [session, signOut])

  useEffect(() => {
    return subscribeToStorage(() => {
      const next = readSession()
      setSession((previous) => {
        if (!next) return null
        return previous && previous.lastActiveAt === next.lastActiveAt ? previous : next
      })
    })
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status: session ? 'signed_in' : 'signed_out',
      session,
      isAdmin: Boolean(session?.role === 'admin' && session.isActive),
      isMock: isMockMode,
      inactivityTimeoutMin: env.inactivityTimeoutMin,
      signIn,
      signOut,
      changePassword,
    }),
    [session, signIn, signOut, changePassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}
