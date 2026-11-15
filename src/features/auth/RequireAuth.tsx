import { ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/Button'

import { useAuth } from './AuthProvider'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, isAdmin } = useAuth()
  const location = useLocation()

  if (status === 'signed_out') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }

  if (!isAdmin) return <AccessDeniedPage />

  return <>{children}</>
}

export function AccessDeniedPage() {
  const { signOut, session } = useAuth()

  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="card w-full max-w-md rounded-[24px] p-8 text-center">
        <Logo size={36} className="mx-auto" />
        <h1 className="mt-4 flex items-center justify-center gap-2 text-section-title text-strong">
          <ShieldAlert aria-hidden="true" className="h-5 w-5 text-danger" />
          Access denied
        </h1>
        <p className="mt-2 text-caption text-muted">
          Your account does not have dashboard access. Ask an administrator to activate your profile,
          or sign in with a different account.
        </p>
        {session?.email && (
          <p className="mt-3 rounded-panel border border-border bg-surface-soft px-3 py-2 text-caption text-muted">
            Signed in as <span className="font-semibold text-ink">{session.email}</span>
          </p>
        )}
        <Button variant="secondary" className="mt-5 w-full" onClick={() => signOut('manual')}>
          Sign out
        </Button>
      </div>
    </div>
  )
}

export function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  if (status === 'signed_in') return <Navigate to="/" replace />
  return <>{children}</>
}
