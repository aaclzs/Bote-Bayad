import { CircleAlert, Database, FlaskConical, Play, RotateCcw, Shuffle, Square, Timer, Zap } from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import { formatDateTime, formatRelative } from '@/lib/time'
import { getStats } from '@/lib/mock/queries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import { useMockDb } from '@/lib/mock/useMockDb'

import { useSimulator } from './SimulatorProvider'

function Stat({
  label,
  value,
  hint,
}: {
  label: string
  value: string | number
  hint?: string
}) {
  return (
    <div className="rounded-panel border border-border bg-surface-soft px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-kpi-compact tabular text-strong">{value}</p>
      {hint && <p className="text-caption text-subtle">{hint}</p>}
    </div>
  )
}

export function SimulatorPage() {
  const db = useMockDb()
  const stats = getStats(db, MOCK_DEVICE_ID)
  const {
    running,
    seeding,
    busy,
    outageSecondsLeft,
    log,
    start,
    stop,
    backfill,
    runOutage,
    runChaos,
    runLab,
    autoLabel,
    resetData,
  } = useSimulator()

  const [days, setDays] = useState(7)
  const [confirmReset, setConfirmReset] = useState(false)
  const disabled = Boolean(busy) || seeding

  return (
    <div className="flex flex-col gap-6">
      <Card
        title="Simulated machine"
        description="Events are generated in this browser and applied by the same rules as the ingest endpoint; nothing leaves the device."
        action={
          running ? (
            <Badge tone="ok" icon={<Zap className="h-3.5 w-3.5" />}>
              Live feed running
            </Badge>
          ) : (
            <Badge tone="neutral" icon={<Timer className="h-3.5 w-3.5" />}>
              Feed stopped
            </Badge>
          )
        }
      >
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Stat
            label="Machine"
            value={stats.online ? 'Online' : 'Offline'}
            hint={stats.lastSeenAt ? `last seen ${formatRelative(stats.lastSeenAt)}` : 'never seen'}
          />
          <Stat label="Transactions" value={stats.transactions} hint={`${stats.completed} completed`} />
          <Stat label="Open alerts" value={stats.openAlerts} hint={`${stats.totalAlerts} total`} />
          <Stat label="Heartbeats" value={stats.heartbeats} hint={`${stats.events} raw events`} />
          <Stat label="Bin level" value={stats.binPct === null ? '—' : `${stats.binPct.toFixed(0)}%`} hint="estimated" />
          <Stat label="Jug level" value={stats.jugPct === null ? '—' : `${stats.jugPct.toFixed(0)}%`} />
          <Stat label="Maintenance" value={stats.maintenance} hint="bin emptied + jug replaced" />
          <Stat label="Ingest errors" value={stats.ingestErrors} hint="rejected or clamped events" />
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Button
            leadingIcon={running ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            variant={running ? 'secondary' : 'primary'}
            onClick={running ? stop : start}
            disabled={disabled}
          >
            {running ? 'Stop live feed' : 'Start live feed'}
          </Button>

          <Button
            variant="secondary"
            leadingIcon={<Database className="h-4 w-4" />}
            disabled={disabled}
            onClick={() => void backfill(days)}
          >
            Generate {days} days
          </Button>

          <select
            aria-label="Backfill days"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
            className="h-11 rounded-btn border border-border-strong bg-surface px-3 text-sm text-ink focus-ring"
          >
            {[1, 7, 14].map((option) => (
              <option key={option} value={option}>
                {option} day{option === 1 ? '' : 's'}
              </option>
            ))}
          </select>

          <Button
            variant="secondary"
            leadingIcon={<Timer className="h-4 w-4" />}
            disabled={disabled}
            onClick={() => void runOutage(10)}
          >
            Outage (10 min)
          </Button>

          <Button
            variant="secondary"
            leadingIcon={<Shuffle className="h-4 w-4" />}
            disabled={disabled}
            onClick={() => void runChaos()}
          >
            Chaos batch
          </Button>

          <Button
            variant="secondary"
            leadingIcon={<FlaskConical className="h-4 w-4" />}
            disabled={disabled}
            onClick={() => void runLab(24)}
          >
            Lab trials (24)
          </Button>

          <Button variant="ghost" disabled={disabled} onClick={() => autoLabel(24)}>
            Auto-label recent trials
          </Button>

          <Button
            variant="danger"
            leadingIcon={<RotateCcw className="h-4 w-4" />}
            disabled={disabled}
            onClick={() => setConfirmReset(true)}
            className="ml-auto"
          >
            Reset data
          </Button>
        </div>

        {busy && (
          <p className="mt-4 rounded-panel border border-info-border bg-info-bg px-3 py-2 text-caption text-ink">
            Running <strong>{busy}</strong>
            {outageSecondsLeft !== null && ` — machine offline, flushing in ${outageSecondsLeft}s`}
          </p>
        )}

        {seeding && (
          <p className="mt-4 rounded-panel border border-border bg-surface-soft px-3 py-2 text-caption text-muted">
            Seeding 7 days of history…
          </p>
        )}
      </Card>

      <Card
        title="Ingest results"
        description="Every device request is applied by the mock equivalent of ingest_events(): idempotent, order-tolerant, with per-event rejections."
      >
        {log.length === 0 ? (
          <p className="rounded-panel border border-border bg-surface-soft px-3 py-6 text-center text-caption text-muted">
            No request yet. Start the live feed or run a simulator mode.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-table-head uppercase text-muted">
                  <th className="pb-2 pr-4 font-semibold">Time</th>
                  <th className="pb-2 pr-4 font-semibold">Mode</th>
                  <th className="pb-2 pr-4 text-right font-semibold">Accepted</th>
                  <th className="pb-2 pr-4 text-right font-semibold">Duplicates</th>
                  <th className="pb-2 pr-4 text-right font-semibold">Rejected</th>
                  <th className="pb-2 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody>
                {log.map((entry) => (
                  <tr key={entry.id} className="border-t border-border">
                    <td className="py-2 pr-4 text-caption text-muted" title={formatDateTime(entry.at)}>
                      {formatRelative(entry.at)}
                    </td>
                    <td className="py-2 pr-4 font-medium text-ink">{entry.mode}</td>
                    <td className="py-2 pr-4 text-right tabular">{entry.accepted}</td>
                    <td className="py-2 pr-4 text-right tabular">{entry.duplicates}</td>
                    <td className="py-2 pr-4 text-right tabular">
                      {entry.rejected > 0 ? (
                        <span className="inline-flex items-center gap-1 text-warn">
                          <CircleAlert aria-hidden="true" className="h-3.5 w-3.5" />
                          {entry.rejected}
                        </span>
                      ) : (
                        0
                      )}
                    </td>
                    <td className="py-2 text-caption text-muted">{entry.note ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="What each mode does" description="DATABASE_AND_API.md §10">
        <dl className="grid grid-cols-1 gap-4 text-caption xl:grid-cols-2">
          {[
            ['live', 'Heartbeat every 10 s (mock), a bottle every 7–14 s, ~70 % accepted, level drift, alerts and SMS results that arrive later.'],
            ['backfill', 'Historical data with a daily rhythm and peaks around 10:00–11:00 and 12:00–13:00 Asia/Manila, sent in batches of 100 with old occurred_at.'],
            ['outage', 'Stops sending, queues events locally, then flushes them late. The offline detector raises a device_offline alert while the feed is down.'],
            ['chaos', 'Wrong token (401), duplicates, shuffled order, a level above 100 % (clamped), a rejected validation without a reason, and a future-dated event.'],
            ['lab', 'Trials with a known ground truth so the Lab Testing page has something to label (a few are misclassified on purpose).'],
          ].map(([name, description]) => (
            <div key={name} className="rounded-panel border border-border bg-surface-soft p-3">
              <dt className="font-semibold text-ink">{name}</dt>
              <dd className="mt-1 text-muted">{description}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {confirmReset && (
        <Modal
          title="Reset demo data"
          description="Deletes the in-browser database and regenerates 7 days of history. Nothing outside this browser is touched."
          onClose={() => setConfirmReset(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmReset(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirmReset(false)
                  resetData()
                }}
              >
                Reset data
              </Button>
            </>
          }
        >
          <p className="text-caption text-muted">
            Useful before a demo or a screenshot run: the simulator restarts from a clean, seeded
            state.
          </p>
        </Modal>
      )}
    </div>
  )
}
