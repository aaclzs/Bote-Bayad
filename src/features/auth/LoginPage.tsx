import { CircleAlert, Lock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/ToastProvider'
import { env, isMockMode, supabaseConfigIssues } from '@/lib/env'

import { useAuth } from './AuthProvider'
import { clearSignOutReason, readSignOutReason } from './authStore'

const credentialsSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
})

export function LoginPage() {
  const { signIn } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [notice] = useState(() => {
    const reason = readSignOutReason()
    const params = new URLSearchParams(window.location.search)
    if (params.get('reset') === '1') return 'Your password was updated. Sign in with the new password.'
    if (reason === 'inactivity') {
      return `You were signed out after ${env.inactivityTimeoutMin} minutes of inactivity.`
    }
    if (reason === 'expired') {
      return 'You were signed out from another active session.'
    }
    return null
  })

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)

    const parsed = credentialsSchema.safeParse({ email, password })
    if (!parsed.success) {
      const errors: { email?: string; password?: string } = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as 'email' | 'password'
        errors[key] ??= issue.message
      }
      setFieldErrors(errors)
      return
    }

    setFieldErrors({})
    setPending(true)
    const result = await signIn(parsed.data.email, parsed.data.password)
    setPending(false)

    if (!result.ok) {
      setFormError(result.error)
      return
    }
    clearSignOutReason()
    toast.success('Signed in successfully.')
    navigate('/', { replace: true })
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-10 h-[420px] w-[420px] rounded-full bg-blue-300/40 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-0 h-[380px] w-[380px] rounded-full bg-aqua-200/40 blur-3xl"
      />

      <div className="relative w-full max-w-[420px]">
        <div className="card rounded-[24px] p-10">
          <div className="flex items-center gap-3">
            <Logo size={36} />
            <div>
              <h1 className="text-section-title text-strong">Bote-Bayad Admin Dashboard</h1>
              <p className="text-caption text-muted">Remote vending machine monitoring</p>
            </div>
          </div>

          {notice && (
            <p
              role="status"
              className="mt-5 rounded-panel border border-info-border bg-info-bg p-3 text-caption text-ink"
            >
              {notice}
            </p>
          )}

          <form className="mt-6 flex flex-col gap-4" onSubmit={onSubmit} noValidate>
            <Input
              label="Email"
              type="email"
              name="email"
              autoComplete="username"
              placeholder="admin@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={fieldErrors.email}
              disabled={pending}
              autoFocus
            />
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              placeholder="••••••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
              disabled={pending}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="flex h-9 items-center justify-center rounded-btn px-2 text-caption font-semibold text-muted transition-colors hover:bg-blue-50 hover:text-blue-600 focus-ring"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              }
            />

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-panel border border-danger-border bg-danger-bg p-3 text-caption text-danger"
              >
                <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{formError}</p>
              </div>
            )}

            <Button type="submit" className="mt-1 w-full" loading={pending}>
              Sign in
            </Button>
          </form>

          <div className="mt-4 flex items-center justify-between text-caption">
            <Link to="/forgot-password" className="font-semibold text-blue-600 hover:underline">
              Forgot password?
            </Link>
            <span className="text-subtle">Administrator access only</span>
          </div>

          {!isMockMode && supabaseConfigIssues.length > 0 && (
            <div className="mt-4 flex items-start gap-2 rounded-panel border border-warn-border bg-warn-bg p-3 text-caption text-ink">
              <Lock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              <div>
                <p className="font-semibold">Supabase is not configured yet</p>
                <ul className="mt-1 space-y-0.5 text-muted">
                  {supabaseConfigIssues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
