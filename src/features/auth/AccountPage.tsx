import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'

import { useAuth } from './AuthProvider'

export function AccountPage() {
  const { session, changePassword } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)

  if (!session) return null

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setDone(false)

    if (next.length < 12) {
      setError('Use at least 12 characters.')
      return
    }
    if (next !== confirm) {
      setError('The new passwords do not match.')
      return
    }

    setPending(true)
    const result = await changePassword(current, next)
    setPending(false)

    if (!result.ok) {
      setError(result.error)
      return
    }

    setCurrent('')
    setNext('')
    setConfirm('')
    setDone(true)
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Card title="Profile">
        <dl className="flex flex-col gap-4">
          <div>
            <dt className="text-caption text-muted">Name</dt>
            <dd className="text-sm font-semibold text-strong">{session.fullName}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Email</dt>
            <dd className="text-sm text-ink">{session.email}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Role</dt>
            <dd className="mt-1">
              <Badge tone="info" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                Administrator
              </Badge>
            </dd>
          </div>
        </dl>
      </Card>

      <Card title="Change password">
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <Input
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            disabled={pending}
          />
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            disabled={pending}
            hint="At least 12 characters."
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            error={error}
            disabled={pending}
          />

          {done && (
            <p className="flex items-center gap-2 rounded-panel border border-ok-border bg-ok-bg p-3 text-caption text-ink">
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-ok" />
              Password updated.
            </p>
          )}

          <div>
            <Button type="submit" loading={pending}>
              Update password
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
