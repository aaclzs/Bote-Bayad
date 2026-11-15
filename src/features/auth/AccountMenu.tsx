import { ChevronDown, LogOut, UserRound } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'

import { useAuth } from './AuthProvider'

function initials(name: string, email: string): string {
  const source = name.trim() || email
  const words = source.split(/\s+/).filter(Boolean)
  if (words.length >= 2) {
    return (words[0][0] + words[words.length - 1][0]).toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export function AccountMenu() {
  const { session, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!session) return null

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${session.fullName}`}
        className="flex items-center gap-1 rounded-full p-0.5 transition-colors hover:bg-blue-50 focus-ring"
      >
        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-100 to-blue-200 text-[13px] font-semibold text-blue-700 ring-2 ring-white"
        >
          {initials(session.fullName, session.email)}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 text-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Account"
          className="absolute right-0 top-full z-30 mt-2 w-[240px] overflow-hidden rounded-panel border border-border bg-surface shadow-pop"
        >
          <div className="border-b border-border px-4 py-3">
            <p className="truncate text-[13px] font-semibold text-strong">{session.fullName}</p>
            <p className="truncate text-caption text-muted">{session.email}</p>
            <div className="mt-2">
              <Badge tone="info">Admin</Badge>
            </div>
          </div>

          <Link
            to="/account"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-caption text-ink transition-colors hover:bg-blue-50 focus-ring"
          >
            <UserRound aria-hidden="true" className="h-4 w-4 text-muted" />
            My Account
          </Link>

          <button
            type="button"
            role="menuitem"
            onClick={() => signOut('manual')}
            className="flex w-full items-center gap-2 border-t border-border px-4 py-2.5 text-left text-caption text-ink transition-colors hover:bg-blue-50 focus-ring"
          >
            <LogOut aria-hidden="true" className="h-4 w-4 text-muted" />
            Logout
          </button>
        </div>
      )}
    </div>
  )
}
