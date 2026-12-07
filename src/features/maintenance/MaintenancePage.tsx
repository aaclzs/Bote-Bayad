import { Droplets, NotebookPen, PackageOpen, Timer, Trash2, Wrench } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StaleNotice } from '@/components/ui/StaleNotice'
import { StatCard } from '@/components/ui/StatCard'
import { useAuth } from '@/features/auth/AuthProvider'
import { useSimulator } from '@/features/simulator/SimulatorProvider'
import { formatInteger, formatNumber } from '@/lib/format'
import { addMaintenanceNote } from '@/lib/mock/actions'
import { listMaintenanceEvents, maintenanceSummary } from '@/lib/mock/maintenanceQueries'
import { isOnline } from '@/lib/mock/queries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import { useMockDb } from '@/lib/mock/useMockDb'
import { formatDateTime, formatDuration, formatRelative } from '@/lib/time'
import { useNow } from '@/lib/useNow'

import { MaintenanceNoteDialog } from './MaintenanceNoteDialog'

function MaintenanceSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-[118px]" />
        ))}
      </div>
      <Skeleton className="h-[420px]" />
    </div>
  )
}

export function MaintenancePage() {
  const db = useMockDb()
  const now = useNow(15_000)
  const { seeding } = useSimulator()
  const { session } = useAuth()
  const [noteEventId, setNoteEventId] = useState<string | null>(null)

  const events = useMemo(() => listMaintenanceEvents(db, MOCK_DEVICE_ID), [db])
  const summary = useMemo(() => maintenanceSummary(db, MOCK_DEVICE_ID), [db])
  const noteEvent = noteEventId ? events.find((event) => event.id === noteEventId) ?? null : null

  const device = db.devices.find((row) => row.id === MOCK_DEVICE_ID)
  const online = isOnline(device?.lastSeenAt ?? null, db.settings.offline_after_s, now)
  const actor = session?.userId ?? 'mock-admin-0001'

  if (seeding) return <MaintenanceSkeleton />

  return (
    <div className="flex flex-col gap-5">
      {!online && (
        <StaleNotice
          lastSeenAt={device?.lastSeenAt ?? null}
          offlineAfterS={db.settings.offline_after_s}
          now={now}
          subject="Maintenance data"
        />
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Last bin emptied"
          value={summary.lastBinEmptied ? formatRelative(summary.lastBinEmptied.occurredAt, new Date(now)) : '—'}
          icon={Trash2}
          helper={
            summary.lastBinEmptied
              ? `${formatDateTime(summary.lastBinEmptied.occurredAt)} · ${formatInteger(summary.lastBinEmptied.bottleCountBefore)} bottles`
              : 'No bin-emptied event yet'
          }
          hint="Latest bin_emptied maintenance event reported by the machine."
        />
        <StatCard
          label="Last jug replaced"
          value={summary.lastJugReplaced ? formatRelative(summary.lastJugReplaced.occurredAt, new Date(now)) : '—'}
          icon={Droplets}
          helper={
            summary.lastJugReplaced
              ? `${formatDateTime(summary.lastJugReplaced.occurredAt)} · ${formatNumber(summary.lastJugReplaced.levelAfterPct, 0)}% after`
              : 'No jug-replaced event yet'
          }
          hint="Latest jug_replaced maintenance event reported by the machine."
        />
        <StatCard
          label="Average bin interval"
          value={formatDuration(summary.averageBinIntervalS)}
          icon={Timer}
          helper={`${formatInteger(summary.binEmptiedCount)} bin-emptied events`}
          hint="Mean time between consecutive bin_emptied events. Shown as — with fewer than two events."
        />
        <StatCard
          label="Bottles per cycle"
          value={formatNumber(summary.averageBottlesPerCycle, 1)}
          icon={PackageOpen}
          helper={`${formatInteger(summary.bottlesPerCycleN)} cycles with a bottle count`}
          hint="Mean bin_bottle_count recorded immediately before each bin_emptied event."
        />
        <StatCard
          label="Transactions per jug"
          value={formatNumber(summary.transactionsPerJug, 1)}
          icon={Wrench}
          helper={`${formatInteger(summary.completedTransactions)} completed ÷ ${formatInteger(summary.jugReplacedCount)} jug replacements`}
          hint="Completed transactions divided by jug_replaced events."
        />
      </div>

      <Card
        title="Maintenance timeline"
        description="Newest first. Events come from the machine; only the note is editable."
      >
        {events.length === 0 ? (
          <EmptyState
            title="No data yet"
            description="No maintenance events have been received. The simulator adds them during bin-full and jug-empty cycles."
          />
        ) : (
          <ol className="flex flex-col">
            {events.map((event, index) => {
              const Icon = event.kind === 'bin_emptied' ? Trash2 : Droplets
              const title = event.kind === 'bin_emptied' ? 'Bin emptied' : 'Jug replaced'
              return (
                <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
                  {index < events.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="absolute left-[17px] top-9 h-full w-px bg-blue-200"
                    />
                  )}
                  <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                    <Icon aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-[13px] font-semibold text-strong">{title}</p>
                      <p className="text-[11.5px] tabular text-subtle">
                        {formatDateTime(event.occurredAt)}
                      </p>
                    </div>
                    <p className="mt-0.5 text-caption text-muted">
                      Level {event.levelBeforePct === null ? '—' : `${formatNumber(event.levelBeforePct, 1)}%`}{' '}
                      → {event.levelAfterPct === null ? '—' : `${formatNumber(event.levelAfterPct, 1)}%`}
                      {event.bottleCountBefore !== null && (
                        <> · {formatInteger(event.bottleCountBefore)} bottles before</>
                      )}
                    </p>
                    {event.note && (
                      <p className="mt-1.5 rounded-panel border border-border bg-surface-soft px-3 py-2 text-caption text-ink">
                        {event.note}
                      </p>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1 h-8 px-2"
                      leadingIcon={<NotebookPen className="h-3.5 w-3.5" />}
                      onClick={() => setNoteEventId(event.id)}
                    >
                      {event.note ? 'Edit note' : 'Add note'}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </Card>

      {noteEvent && (
        <MaintenanceNoteDialog
          event={noteEvent}
          onClose={() => setNoteEventId(null)}
          onSave={(note) => {
            addMaintenanceNote(noteEvent.id, note, actor)
            setNoteEventId(null)
          }}
        />
      )}
    </div>
  )
}
