import { Camera, Clock3, KeyRound, Monitor, ShieldCheck, Trash2 } from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/ToastProvider'
import { formatDateTime, formatRelativeLong } from '@/lib/time'
import { useNow } from '@/lib/useNow'

import { AvatarCropDialog } from './AvatarCropDialog'
import { useAuth, type AuthActionResult } from './AuthProvider'
import { MAX_AVATAR_BYTES, isAvatarType } from './avatarCrop'
import { initials } from './initials'
import {
  MIN_PASSWORD_LENGTH,
  PASSWORD_LENGTH_ERROR,
  PASSWORD_LENGTH_HINT,
} from './passwordPolicy'
import type { ActiveSession, AuthSession } from './authStore'

function splitName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  return {
    first: parts[0] ?? '',
    last: parts.slice(1).join(' '),
  }
}

function ProfileHeader({
  session,
  onSaveAvatar,
  onRemoveAvatar,
  onSaveName,
}: {
  session: AuthSession
  onSaveAvatar: (dataUrl: string) => Promise<AuthActionResult>
  onRemoveAvatar: () => Promise<AuthActionResult>
  onSaveName: (firstName: string, lastName: string) => Promise<AuthActionResult>
}) {
  const toast = useToast()
  const [cropSource, setCropSource] = useState<string | null>(null)
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [firstName, setFirstName] = useState(() => splitName(session.fullName).first)
  const [lastName, setLastName] = useState(() => splitName(session.fullName).last)
  const [firstNameError, setFirstNameError] = useState<string | null>(null)
  const [lastNameError, setLastNameError] = useState<string | null>(null)
  const [savingName, setSavingName] = useState(false)
  const photoMenuRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const next = splitName(session.fullName)
    setFirstName(next.first)
    setLastName(next.last)
  }, [session.fullName])

  useEffect(() => {
    if (!photoMenuOpen) return

    const onPointerDown = (event: PointerEvent) => {
      if (!photoMenuRef.current?.contains(event.target as Node)) setPhotoMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPhotoMenuOpen(false)
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [photoMenuOpen])

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!isAvatarType(file.type)) {
      toast.error('Choose a PNG, JPG or WebP image.')
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error('The image must be 512 KB or smaller.')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        toast.error('That file could not be read.')
        return
      }
      setCropSource(reader.result)
    }
    reader.onerror = () => {
      toast.error('That file could not be read.')
    }
    reader.readAsDataURL(file)
  }

  const saveAvatar = async (dataUrl: string) => {
    const result = await onSaveAvatar(dataUrl)
    if (result.ok) {
      setCropSource(null)
      toast.success('Profile photo saved.')
    }
    return result
  }

  const removePhoto = async () => {
    if (removing) return
    setRemoving(true)
    const result = await onRemoveAvatar()
    setRemoving(false)
    setConfirmRemove(false)
    if (result.ok) toast.success('Profile photo removed.')
    else toast.error(result.error)
  }

  const saveName = async (event: FormEvent) => {
    event.preventDefault()
    if (savingName) return

    const first = firstName.trim()
    const last = lastName.trim()
    const firstError = !first
      ? 'First name is required.'
      : first.length > 60
        ? 'First name must be 60 characters or fewer.'
        : null
    const lastError = !last
      ? 'Last name is required.'
      : last.length > 60
        ? 'Last name must be 60 characters or fewer.'
        : null

    setFirstNameError(firstError)
    setLastNameError(lastError)
    if (firstError || lastError) return

    setSavingName(true)
    try {
      const result = await onSaveName(first, last)
      if (!result.ok) {
        toast.error(result.error)
        return
      }

      setFirstName(first)
      setLastName(last)
      toast.success('Profile updated.')
    } catch {
      toast.error('Your profile could not be saved. Try again.')
    } finally {
      setSavingName(false)
    }
  }

  return (
    <Card title="Profile" fill className="h-full">
      <div className="flex flex-1 flex-col gap-5">
        <div className="flex items-center gap-5">
          <div ref={photoMenuRef} className="relative h-24 w-24 shrink-0">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-100 to-blue-200 text-[28px] font-semibold tracking-tight text-blue-700 ring-4 ring-white shadow-card">
              {session.avatarUrl ? (
                <img
                  src={session.avatarUrl}
                  alt={`${session.fullName} profile photo`}
                  className="h-full w-full object-cover"
                />
              ) : (
                initials(session.fullName, session.email)
              )}
            </div>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={photoMenuOpen}
              aria-label="Photo options"
              title="Photo options"
              onClick={() => setPhotoMenuOpen((open) => !open)}
              className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-white shadow-card transition-transform hover:scale-105 focus-ring"
            >
              <Camera aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label="Upload profile picture"
              onChange={onFileChange}
            />
            {photoMenuOpen && (
              <div
                role="menu"
                aria-label="Photo options"
                className="absolute left-0 top-full z-20 mt-2 w-40 overflow-hidden rounded-panel border border-border bg-surface shadow-pop"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPhotoMenuOpen(false)
                    fileInputRef.current?.click()
                  }}
                  className="flex w-full items-center px-3 py-2 text-left text-[12.5px] font-medium text-ink transition-colors hover:bg-blue-50 focus-ring"
                >
                  Upload photo
                </button>
                {session.avatarUrl && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPhotoMenuOpen(false)
                      setConfirmRemove(true)
                    }}
                    className="flex w-full items-center gap-2 border-t border-border px-3 py-2 text-left text-[12.5px] font-medium text-danger transition-colors hover:bg-danger-bg focus-ring"
                  >
                    <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    Remove photo
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="min-w-0 text-left">
            <h2 className="break-words text-[24px] font-bold leading-7 tracking-[-0.01em] text-strong">
              {session.fullName}
            </h2>
            <p className="mt-0.5 break-all text-caption text-muted">{session.email}</p>
            <div className="mt-2 flex justify-start">
              <Badge tone="info" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                Administrator
              </Badge>
            </div>
          </div>
        </div>

        {cropSource && (
          <AvatarCropDialog
            source={cropSource}
            onCancel={() => setCropSource(null)}
            onSave={saveAvatar}
          />
        )}

        {confirmRemove && (
          <Modal
            portal
            dense
            title="Remove profile photo?"
            onClose={() => setConfirmRemove(false)}
            footer={
              <>
                <Button
                  variant="secondary"
                  onClick={() => setConfirmRemove(false)}
                  disabled={removing}
                >
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  loading={removing}
                  leadingIcon={<Trash2 aria-hidden="true" className="h-3.5 w-3.5" />}
                  onClick={() => void removePhoto()}
                >
                  Remove photo
                </Button>
              </>
            }
          >
            <p className="text-caption text-muted">
              This permanently removes the current profile photo from your account.
            </p>
          </Modal>
        )}

        <div className="border-t border-border pt-4">
          <form onSubmit={saveName} className="flex flex-col gap-4" noValidate>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="First name"
                autoComplete="given-name"
                maxLength={60}
                value={firstName}
                error={firstNameError}
                onChange={(event) => {
                  setFirstName(event.target.value)
                  setFirstNameError(null)
                }}
              />
              <Input
                label="Last name"
                autoComplete="family-name"
                maxLength={60}
                value={lastName}
                error={lastNameError}
                onChange={(event) => {
                  setLastName(event.target.value)
                  setLastNameError(null)
                }}
              />
            </div>
            <div>
              <Button type="submit" loading={savingName}>
                Save changes
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Card>
  )
}

function ActivityRow({
  icon,
  label,
  value,
  detail,
}: {
  icon: ReactNode
  label: string
  value: string
  detail?: string
}) {
  return (
    <div className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-blue-50 text-blue-600">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-caption text-muted">{label}</p>
        <p className="text-[13px] font-semibold tabular text-ink">{value}</p>
        {detail && <p className="mt-0.5 text-[11.5px] text-subtle">{detail}</p>}
      </div>
    </div>
  )
}

function AccountActivity({
  session,
  sessions,
  now,
  onSignOutOthers,
}: {
  session: AuthSession
  sessions: ActiveSession[]
  now: number
  onSignOutOthers: () => number
}) {
  const toast = useToast()
  const nowDate = new Date(now)

  return (
    <Card title="Account activity" fill className="h-full">
      <div className="flex flex-1 flex-col divide-y divide-border">
        <ActivityRow
          icon={<Clock3 aria-hidden="true" className="h-4 w-4" />}
          label="Last login"
          value={formatDateTime(new Date(session.lastLoginAt))}
          detail={formatRelativeLong(new Date(session.lastLoginAt), nowDate)}
        />
        <ActivityRow
          icon={<KeyRound aria-hidden="true" className="h-4 w-4" />}
          label="Password last changed"
          value={
            session.passwordChangedAt
              ? formatRelativeLong(new Date(session.passwordChangedAt), nowDate)
              : 'Not recorded yet'
          }
          detail={
            session.passwordChangedAt
              ? formatDateTime(new Date(session.passwordChangedAt))
              : 'Change your password below to start tracking it.'
          }
        />

        <div className="flex items-start gap-3 py-3 last:pb-0">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-blue-50 text-blue-600">
            <Monitor aria-hidden="true" className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-caption text-muted">Active sessions</p>
            <ul className="mt-2 flex flex-col gap-2">
              {sessions.map((row) => {
                const current = row.id === session.sessionId
                return (
                  <li
                    key={row.id}
                    className="flex flex-col gap-1 rounded-panel border border-border bg-surface-soft px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[12.5px] font-semibold text-ink">
                        {current ? 'Current session' : 'Other session'}
                      </p>
                      {current && <Badge tone="ok">Current</Badge>}
                    </div>
                    <p className="text-[11.5px] text-subtle">
                      {row.deviceLabel} ·{' '}
                      {current
                        ? 'active now'
                        : `last active ${formatRelativeLong(new Date(row.lastActiveAt), nowDate)}`}
                    </p>
                  </li>
                )
              })}
            </ul>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p className="text-[11.5px] text-subtle">
                {sessions.length} active session{sessions.length === 1 ? '' : 's'}
              </p>
              <Button
                variant="secondary"
                size="sm"
                disabled={sessions.length <= 1}
                onClick={() => {
                  const removed = onSignOutOthers()
                  if (removed > 0) {
                    toast.success(
                      `Signed out ${removed} other session${removed === 1 ? '' : 's'}.`,
                    )
                  }
                }}
              >
                Sign out other sessions
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Card>
  )
}

function ChangePassword() {
  const { changePassword } = useAuth()
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [currentError, setCurrentError] = useState<string | null>(null)
  const [nextError, setNextError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setCurrentError(null)
    setNextError(null)
    setConfirmError(null)

    if (next.length < MIN_PASSWORD_LENGTH) {
      setNextError(PASSWORD_LENGTH_ERROR)
      return
    }
    if (next !== confirm) {
      setConfirmError('The new passwords do not match.')
      return
    }

    setPending(true)
    const result = await changePassword(current, next)
    setPending(false)

    if (!result.ok) {
      if (result.error.toLowerCase().includes('current password')) {
        setCurrentError(result.error)
      } else {
        toast.error(result.error)
      }
      return
    }

    setCurrent('')
    setNext('')
    setConfirm('')
    toast.success('Password updated.')
  }

  return (
    <Card title="Change password" className="h-full">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Input
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={current}
            error={currentError}
            onChange={(event) => {
              setCurrent(event.target.value)
              setCurrentError(null)
            }}
            disabled={pending}
          />
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            value={next}
            error={nextError}
            onChange={(event) => {
              setNext(event.target.value)
              setNextError(null)
            }}
            disabled={pending}
            hint={PASSWORD_LENGTH_HINT}
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirm}
            error={confirmError}
            onChange={(event) => {
              setConfirm(event.target.value)
              setConfirmError(null)
            }}
            disabled={pending}
          />
        </div>

        <div className="pt-1">
          <Button type="submit" loading={pending}>
            Update password
          </Button>
        </div>
      </form>
    </Card>
  )
}

export function AccountPage() {
  const {
    session,
    sessions,
    saveAvatar,
    removeAvatar,
    saveProfileName,
    signOutOtherSessions,
  } = useAuth()
  const now = useNow(15_000)

  if (!session) return null

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <ProfileHeader
        session={session}
        onSaveAvatar={saveAvatar}
        onRemoveAvatar={removeAvatar}
        onSaveName={saveProfileName}
      />
      <AccountActivity
        session={session}
        sessions={sessions}
        now={now}
        onSignOutOthers={signOutOtherSessions}
      />
      <div className="lg:col-span-2">
        <ChangePassword />
      </div>
    </div>
  )
}
