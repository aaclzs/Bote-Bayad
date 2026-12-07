import { CircleAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { isMockMode } from '@/lib/env'

import { clearSession, consumeRecoveryToken, setPassword } from './authStore'
import { MIN_PASSWORD_LENGTH, PASSWORD_LENGTH_ERROR } from './passwordPolicy'

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get('token') ?? ''

  const [password, setPasswordValue] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(PASSWORD_LENGTH_ERROR)
      return
    }
    if (password !== confirm) {
      setError('The passwords do not match.')
      return
    }

    setPending(true)
    await new Promise((resolve) => setTimeout(resolve, 300))

    const result = consumeRecoveryToken(token)
    if (!result.ok) {
      setPending(false)
      setError('This recovery link is invalid or has expired. Request a new one.')
      return
    }

    setPassword(password)
    clearSession()
    setPending(false)
    navigate('/login?reset=1', { replace: true })
  }

  const linkInvalid = !token && isMockMode

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-10">
      <div className="card w-full max-w-[460px] rounded-[24px] p-10">
        <div className="flex items-center gap-3">
          <Logo size={32} />
          <h1 className="text-section-title text-strong">Set a new password</h1>
        </div>

        {linkInvalid ? (
          <div className="mt-4">
            <div className="flex items-start gap-2 rounded-panel border border-danger-border bg-danger-bg p-3 text-caption text-danger">
              <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <p>No recovery token in this link. Request a new recovery link to continue.</p>
            </div>
            <Link to="/forgot-password">
              <Button size="sm" className="mt-4">
                Request a new link
              </Button>
            </Link>
          </div>
        ) : (
          <>
            <p className="mt-3 text-caption text-muted">
              Choose a password of at least {MIN_PASSWORD_LENGTH} characters. Signing in elsewhere
              will require the new password.
            </p>

            <form className="mt-6 flex flex-col gap-4" onSubmit={onSubmit} noValidate>
              <Input
                label="New password"
                type="password"
                name="password"
                autoComplete="new-password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPasswordValue(event.target.value)}
                disabled={pending}
                autoFocus
              />
              <Input
                label="Confirm new password"
                type="password"
                name="confirmPassword"
                autoComplete="new-password"
                placeholder="••••••••"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                error={error}
                disabled={pending}
              />
              <Button type="submit" className="w-full" loading={pending}>
                Update password
              </Button>
            </form>
          </>
        )}

        <Link
          to="/login"
          className="mt-6 inline-block text-caption font-semibold text-blue-600 hover:underline"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  )
}
