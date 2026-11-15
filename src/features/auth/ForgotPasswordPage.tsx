import { ArrowLeft, MailCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { z } from 'zod'

import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { isMockMode } from '@/lib/env'

import { issueRecoveryToken, readCredentials } from './authStore'

const emailSchema = z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.')

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [mockToken, setMockToken] = useState<string | null>(null)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const parsed = emailSchema.safeParse(email)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid email address.')
      return
    }
    setError(null)
    setPending(true)

    await new Promise((resolve) => setTimeout(resolve, 400))

    if (isMockMode && readCredentials().email === parsed.data.toLowerCase()) {
      setMockToken(issueRecoveryToken(parsed.data))
    } else {
      setMockToken(null)
    }

    setPending(false)
    setSent(true)
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-10">
      <div className="card w-full max-w-[460px] rounded-[24px] p-10">
        <div className="flex items-center gap-3">
          <Logo size={32} />
          <h1 className="text-section-title text-strong">Reset your password</h1>
        </div>

        {sent ? (
          <div className="mt-4">
            <div className="flex items-start gap-2 rounded-panel border border-ok-border bg-ok-bg p-3 text-caption text-ink">
              <MailCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
              <p>
                If <span className="font-semibold">{email.trim()}</span> belongs to an admin account, a
                recovery link is on its way. The link expires in 30 minutes.
              </p>
            </div>

            {isMockMode && mockToken && (
              <div className="mt-4">
                <Link to={`/reset-password?token=${mockToken}`}>
                  <Button size="sm">Open reset form</Button>
                </Link>
              </div>
            )}

            <Link
              to="/login"
              className="mt-6 inline-flex items-center gap-1.5 text-caption font-semibold text-blue-600 hover:underline"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Back to sign in
            </Link>
          </div>
        ) : (
          <>
            <p className="mt-3 text-caption text-muted">
              Enter the email address of your admin account. If it exists, a recovery link is sent that
              expires automatically.
            </p>

            <form className="mt-6 flex flex-col gap-4" onSubmit={onSubmit} noValidate>
              <Input
                label="Email"
                type="email"
                name="email"
                autoComplete="username"
                placeholder="admin@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                error={error}
                disabled={pending}
                autoFocus
              />
              <Button type="submit" className="w-full" loading={pending}>
                Send recovery link
              </Button>
            </form>

            <Link
              to="/login"
              className="mt-6 inline-flex items-center gap-1.5 text-caption font-semibold text-blue-600 hover:underline"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
