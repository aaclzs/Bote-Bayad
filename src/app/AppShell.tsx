import { clsx } from 'clsx'
import { Clock, Monitor } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'

import { BrandMark } from '@/components/BrandMark'
import { AccountMenu } from '@/features/auth/AccountMenu'
import { formatClockLine } from '@/lib/time'
import { useNow } from '@/lib/useNow'

import { ErrorBoundary } from './ErrorBoundary'
import {
  ALL_NAV_ITEMS,
  FOOTER_NAV_GROUPS,
  NAV_GROUPS,
  type NavGroup,
  type NavItem,
} from './nav'

function NavEntry({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <li>
      <NavLink
        to={item.to}
        end={item.end}
        title={item.label}
        className={({ isActive }) =>
          clsx(
            'nav-item-compact group relative flex items-center gap-3 rounded-btn px-3 text-[13px] font-medium transition-colors duration-150 focus-ring',
            isActive ? 'bg-blue-50 text-blue-600' : 'text-muted hover:bg-surface-soft hover:text-ink',
          )
        }
      >
        {({ isActive }) => (
          <>
            <span
              aria-hidden="true"
              className={clsx(
                'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition-opacity',
                isActive ? 'bg-blue-600 opacity-100' : 'opacity-0',
              )}
            />
            <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
            <span className="hidden truncate xl:inline">{item.label}</span>
          </>
        )}
      </NavLink>
    </li>
  )
}

function NavGroups({ groups }: { groups: NavGroup[] }) {
  return (
    <ul className="flex flex-col">
      {groups.map((group, index) => (
        <li
          key={group.id}
          className={index > 0 ? 'mt-1.5 border-t border-border pt-1.5' : undefined}
        >
          <p className="hidden px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle xl:block">
            {group.label}
          </p>
          <ul className="nav-list-compact flex flex-col" aria-label={group.label}>
            {group.items.map((item) => (
              <NavEntry key={item.to} item={item} />
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}

function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-[72px] shrink-0 flex-col overflow-hidden border-r border-border bg-surface-glass backdrop-blur-[14px] lg:flex xl:w-[248px]">
      <div className="flex h-[72px] shrink-0 items-center justify-center border-b border-border px-4">
        <span className="xl:hidden">
          <BrandMark collapsed />
        </span>
        <span className="hidden xl:block">
          <BrandMark />
        </span>
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-2">
        <NavGroups groups={NAV_GROUPS} />
      </nav>

      <nav aria-label="Support" className="mt-auto shrink-0 border-t border-border px-3 pb-2.5 pt-1.5">
        <NavGroups groups={FOOTER_NAV_GROUPS} />
      </nav>
    </aside>
  )
}

function ViewportNotice() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-base p-8 lg:hidden">
      <div className="card max-w-sm p-6 text-center">
        <Monitor aria-hidden="true" className="mx-auto h-8 w-8 text-blue-400" strokeWidth={1.75} />
        <h1 className="mt-3 text-section-title text-strong">Wider screen needed</h1>
        <p className="mt-1.5 text-caption text-muted">
          Please use a laptop or desktop screen for the dashboard.
        </p>
      </div>
    </div>
  )
}

export function AppShell() {
  const location = useLocation()
  const now = useNow(1_000)

  const active =
    ALL_NAV_ITEMS.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to),
    ) ?? ALL_NAV_ITEMS[0]

  const isSimulator = location.pathname.startsWith('/_simulator')
  const isAccount = location.pathname.startsWith('/account')
  const title = isSimulator ? 'Simulator' : isAccount ? 'My Account' : active.label

  return (
    <>
      <ViewportNotice />
      <div className="flex min-h-screen">
        <Sidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between gap-4 border-b border-border bg-surface-glass px-6 backdrop-blur-[14px] xl:px-8">
            <div className="min-w-0 text-left">
              <h1 className="title-gradient-static truncate text-[26px] font-bold leading-[32px]">
                {title}
              </h1>
              <p className="mt-0.5 flex items-center justify-start gap-1.5 text-[13.5px] leading-[18px] tabular text-muted">
                <Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                <span className="truncate">{formatClockLine(now)}</span>
              </p>
            </div>

            <AccountMenu />
          </header>

          <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-6 xl:px-8">
            <ErrorBoundary key={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </>
  )
}
