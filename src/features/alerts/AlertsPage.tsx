import {
  Bell,
  Check,
  CheckCheck,
  Download,
  FilterX,
  MessageSquare,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Pagination } from '@/components/ui/Pagination'
import { RangeFilter } from '@/components/ui/RangeFilter'
import { Select } from '@/components/ui/Select'
import { Segmented } from '@/components/ui/Segmented'
import { StaleNotice } from '@/components/ui/StaleNotice'
import { StatCard } from '@/components/ui/StatCard'
import { TableSkeleton } from '@/components/ui/TableSkeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { useSimulator } from '@/features/simulator/SimulatorProvider'
import { csvFilename, downloadCsv, toCsvFile } from '@/lib/csv'
import { formatInteger, formatPercent, labelFor } from '@/lib/format'
import { acknowledgeAlert, recordExport } from '@/lib/mock/actions'
import {
  alertDisplayStatus,
  ALERT_CSV_COLUMNS,
  type AlertDisplayStatus,
  type AlertFilters,
} from '@/lib/mock/alertQueries'
import { isOnline } from '@/lib/mock/queries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import type { AlertType, SmsStatus } from '@/lib/mock/types'
import { useMockDb } from '@/lib/mock/useMockDb'
import {
  RANGE_OPTIONS,
  readEnum,
  readPage,
  readPageSize,
  resolveRange,
  withParams,
} from '@/lib/range'
import { formatDateTime, formatRelative } from '@/lib/time'
import { useNow } from '@/lib/useNow'

import { AcknowledgeDialog } from './AcknowledgeDialog'
import {
  ALERT_TYPE_ICON,
  ALERT_TYPE_LABEL,
  SMS_META,
  alertStatusTone,
  severityCircle,
  severityTone,
} from './alertMeta'
import { useAlertCounters, useAlertRows } from './api'

const TYPE_OPTIONS = [
  { value: 'all', label: 'All types' },
  { value: 'jug_low', label: 'Jug low' },
  { value: 'jug_empty', label: 'Jug empty' },
  { value: 'bin_full', label: 'Bin full' },
  { value: 'device_offline', label: 'Device offline' },
  { value: 'sensor_error', label: 'Sensor error' },
] as const

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'open', label: 'Open' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'resolved', label: 'Resolved' },
] as const

const SMS_OPTIONS = [
  { value: 'all', label: 'All SMS statuses' },
  { value: 'sent', label: 'Sent' },
  { value: 'failed', label: 'Failed' },
  { value: 'pending', label: 'Pending' },
  { value: 'not_applicable', label: 'N/A' },
] as const

export function AlertsPage() {
  const [params, setParams] = useSearchParams()
  const now = useNow(15_000)
  const db = useMockDb()
  const { seeding } = useSimulator()
  const { session } = useAuth()
  const range = resolveRange(params, Date.now())

  const tab = readEnum<'open' | 'all'>(params, 'tab', ['open', 'all'], 'open')
  const type = readEnum<AlertType | 'all'>(params, 'type', [
    'all',
    'jug_low',
    'jug_empty',
    'bin_full',
    'device_offline',
    'sensor_error',
  ], 'all')
  const status = readEnum<AlertDisplayStatus | 'all'>(params, 'status', ['all', 'open', 'acknowledged', 'resolved'], 'all')
  const smsStatus = readEnum<SmsStatus | 'all'>(params, 'sms', ['all', 'pending', 'sent', 'failed', 'not_applicable'], 'all')
  const pageSize = readPageSize(params)

  const filters: AlertFilters = {
    fromMs: range.fromMs,
    toMs: range.toMs,
    tab,
    type,
    status,
    smsStatus,
  }

  const allRows = useAlertRows(filters)
  const counters = useAlertCounters(range.fromMs, range.toMs)
  const pageCount = Math.max(1, Math.ceil(allRows.length / pageSize))
  const page = Math.min(readPage(params), pageCount)
  const rows = allRows.slice((page - 1) * pageSize, page * pageSize)

  const [ackId, setAckId] = useState<string | null>(null)
  const ackTarget = ackId ? db.alerts.find((alert) => alert.id === ackId) ?? null : null

  const device = db.devices.find((row) => row.id === MOCK_DEVICE_ID)
  const online = isOnline(device?.lastSeenAt ?? null, db.settings.offline_after_s, now)
  const actor = session?.userId ?? 'mock-admin-0001'

  const update = (patch: Record<string, string | null>) => {
    setParams(withParams(params, patch), { replace: true })
  }

  const onTab = (next: 'open' | 'all') => {
    const patch: Record<string, string | null> = { tab: next, page: null }
    if (next === 'open' && status !== 'all' && status !== 'open') patch.status = null
    update(patch)
  }

  const chips: Array<{ key: string; label: string; clear: () => void }> = []
  if (range.preset === 'custom') {
    chips.push({
      key: 'range',
      label: `Range: ${range.label}`,
      clear: () => update({ range: null, from: null, to: null, page: null }),
    })
  }
  if (type !== 'all') {
    chips.push({
      key: 'type',
      label: `Type: ${labelFor('alertType', type)}`,
      clear: () => update({ type: null, page: null }),
    })
  }
  if (status !== 'all') {
    chips.push({
      key: 'status',
      label: `Status: ${labelFor('alertStatus', status)}`,
      clear: () => update({ status: null, page: null }),
    })
  }
  if (smsStatus !== 'all') {
    chips.push({
      key: 'sms',
      label: `SMS: ${labelFor('smsStatus', smsStatus)}`,
      clear: () => update({ sms: null, page: null }),
    })
  }

  const exportCsv = () => {
    if (allRows.length === 0) return
    downloadCsv(
      csvFilename('alerts', new Date(range.fromMs), new Date(range.toMs)),
      toCsvFile(allRows, ALERT_CSV_COLUMNS),
    )
    recordExport('alerts', range.fromIso, range.toIso, allRows.length, actor)
  }

  const reset = () => setParams(withParams(params, {
    tab: null,
    range: null,
    from: null,
    to: null,
    type: null,
    status: null,
    sms: null,
    page: null,
  }), { replace: true })

  return (
    <div className="flex flex-col gap-5">
      {!online && (
        <StaleNotice
          lastSeenAt={device?.lastSeenAt ?? null}
          offlineAfterS={db.settings.offline_after_s}
          now={now}
          subject="Alert data"
        />
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open alerts"
          value={formatInteger(counters.open)}
          icon={Bell}
          tone={counters.open > 0 ? 'warn' : 'default'}
          helper={`${formatInteger(counters.acknowledged)} acknowledged · ${formatInteger(counters.resolved)} resolved`}
          hint="Unresolved alerts in the selected range, including acknowledged ones."
        />
        <StatCard
          label="Acknowledged"
          value={formatInteger(counters.acknowledged)}
          icon={CheckCheck}
          helper="Still open until resolved"
          hint="Alerts acknowledged by an administrator but not yet resolved automatically."
        />
        <StatCard
          label="SMS sent rate"
          value={formatPercent(counters.sms.sentRate, 1)}
          icon={MessageSquare}
          helper={`${formatInteger(counters.sms.sent)} sent · ${formatInteger(counters.sms.failed)} failed · ${formatInteger(counters.sms.pending)} pending`}
          hint="Sent ÷ (sent + failed). Pending and not-applicable alerts are excluded."
          tone={counters.sms.sentRate !== null && counters.sms.sentRate < 90 ? 'warn' : 'default'}
        />
        <StatCard
          label="SMS failed"
          value={formatInteger(counters.sms.failed)}
          icon={TriangleAlert}
          tone={counters.sms.failed > 0 ? 'danger' : 'default'}
          helper={`${formatInteger(counters.sms.notApplicable)} not applicable`}
          hint="Alerts whose SMS delivery was reported as failed. Offline alerts are not applicable."
        />
      </div>

      <Card>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <Segmented<'open' | 'all'>
              label="Alerts"
              value={tab}
              options={[
                { value: 'open', label: 'Open' },
                { value: 'all', label: 'All' },
              ]}
              onChange={onTab}
            />

            <RangeFilter
              preset={range.preset}
              from={range.fromDate}
              to={range.toDate}
              options={RANGE_OPTIONS}
              onChange={(next) => update({
                range: next.preset,
                from: next.from ?? null,
                to: next.to ?? null,
                page: null,
              })}
            />

            <Select
              label="Type"
              value={type}
              options={TYPE_OPTIONS}
              onChange={(event) => update({ type: event.target.value === 'all' ? null : event.target.value, page: null })}
              containerClassName="w-[160px]"
            />
            <Select
              label="Status"
              value={status}
              options={STATUS_OPTIONS}
              onChange={(event) => update({ status: event.target.value === 'all' ? null : event.target.value, page: null })}
              containerClassName="w-[150px]"
            />
            <Select
              label="SMS status"
              value={smsStatus}
              options={SMS_OPTIONS}
              onChange={(event) => update({ sms: event.target.value === 'all' ? null : event.target.value, page: null })}
              containerClassName="w-[170px]"
            />

            <div className="ml-auto flex items-end gap-2">
              <Button
                variant="secondary"
                leadingIcon={<Download className="h-4 w-4" />}
                onClick={exportCsv}
                disabled={allRows.length === 0}
              >
                Export CSV
              </Button>
              <Button
                variant="ghost"
                leadingIcon={<FilterX className="h-4 w-4" />}
                onClick={reset}
                disabled={chips.length === 0 && tab === 'open'}
              >
                Reset
              </Button>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.clear}
                  className="inline-flex items-center gap-1 rounded-full border border-info-border bg-info-bg px-2.5 py-1 text-[11.5px] font-semibold text-info transition-colors hover:bg-blue-100 focus-ring"
                >
                  {chip.label}
                  <X aria-hidden="true" className="h-3 w-3" />
                </button>
              ))}
            </div>
          )}
        </div>
      </Card>

      <Card
        title="Alert log"
        description={`${formatInteger(allRows.length)} matching alerts · ${range.label}`}
        padded={false}
      >
        {seeding ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No data yet"
            description="No alerts match these filters. Acknowledged alerts stay on the All tab; adjust the range or clear a filter."
          />
        ) : (
          <>
            <div className="max-h-[660px] overflow-auto">
              <table className="w-full min-w-[1180px] border-collapse text-sm" aria-label="Alerts">
                <thead className="sticky top-0 z-10 bg-surface-soft text-left text-table-head uppercase text-muted">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Time</th>
                    <th className="px-3 py-2.5 font-semibold">Type</th>
                    <th className="px-3 py-2.5 font-semibold">Severity</th>
                    <th className="px-3 py-2.5 font-semibold">Message</th>
                    <th className="px-3 py-2.5 font-semibold">SMS status</th>
                    <th className="px-3 py-2.5 font-semibold">SMS time</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 font-semibold">Resolved at / reason</th>
                    <th className="px-5 py-2.5 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((alert) => {
                    const statusValue = alertDisplayStatus(alert)
                    const TypeIcon = ALERT_TYPE_ICON[alert.type]
                    const sms = SMS_META[alert.smsStatus]
                    const SmsIcon = sms.icon
                    return (
                      <tr key={alert.id} className="border-t border-border align-top">
                        <td className="whitespace-nowrap px-5 py-3">
                          <span className="block text-[13px] tabular text-ink">{formatDateTime(alert.occurredAt)}</span>
                          <span className="block text-[11.5px] text-subtle">
                            {formatRelative(alert.occurredAt, new Date(now))}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${severityCircle(alert.severity)}`}>
                              <TypeIcon className="h-4 w-4" />
                            </span>
                            <span className="whitespace-nowrap text-[13px] font-semibold text-ink">
                              {ALERT_TYPE_LABEL[alert.type]}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={severityTone(alert.severity)}>
                            {labelFor('severity', alert.severity)}
                          </Badge>
                        </td>
                        <td className="px-3 py-3">
                          <p className="line-clamp-2 max-w-[260px] text-[13px] text-ink">
                            {alert.message ?? '—'}
                          </p>
                          {typeof alert.details?.['sensor'] === 'string' && (
                            <p className="mt-0.5 text-[11.5px] text-subtle">Sensor: {alert.details['sensor']}</p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={sms.tone} icon={<SmsIcon className="h-3.5 w-3.5" />} title={sms.title}>
                            {sms.label}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-[12.5px] tabular text-ink">
                          {alert.smsSentAt ? formatDateTime(alert.smsSentAt) : '—'}
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone={alertStatusTone(statusValue, alert.severity)}>
                            {labelFor('alertStatus', statusValue)}
                          </Badge>
                          {statusValue === 'acknowledged' && (
                            <div className="mt-1 max-w-[190px] text-[11.5px] text-subtle">
                              <p>{session?.fullName ?? 'Administrator'} · {formatDateTime(alert.acknowledgedAt)}</p>
                              {alert.ackNote && (
                                <p className="line-clamp-2" title={alert.ackNote}>{alert.ackNote}</p>
                              )}
                            </div>
                          )}
                          {statusValue === 'resolved' && alert.acknowledgedAt && (
                            <p className="mt-1 max-w-[190px] text-[11.5px] text-subtle">
                              Acknowledged {formatRelative(alert.acknowledgedAt, new Date(now))}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-[12.5px] text-ink">
                          {alert.resolvedAt ? (
                            <>
                              <span className="block font-semibold">
                                {alert.resolvedBy ? labelFor('resolvedBy', alert.resolvedBy) : 'Resolved'}
                              </span>
                              <span className="block text-[11.5px] tabular text-subtle">
                                {formatDateTime(alert.resolvedAt)}
                              </span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-5 py-3">
                          {statusValue === 'open' ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              leadingIcon={<Check className="h-3.5 w-3.5" />}
                              onClick={() => setAckId(alert.id)}
                            >
                              Acknowledge
                            </Button>
                          ) : statusValue === 'acknowledged' ? (
                            <span className="text-[12.5px] font-semibold text-info">Acknowledged</span>
                          ) : (
                            <span className="text-[12.5px] text-subtle">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              page={page}
              pageCount={pageCount}
              pageSize={pageSize}
              total={allRows.length}
              onPage={(next) => update({ page: String(next) })}
              onPageSize={(size) => update({ pageSize: String(size), page: null })}
            />
          </>
        )}
      </Card>

      {ackTarget && (
        <AcknowledgeDialog
          alert={ackTarget}
          onClose={() => setAckId(null)}
          onConfirm={(note) => {
            acknowledgeAlert(ackTarget.id, note, actor)
            setAckId(null)
          }}
        />
      )}
    </div>
  )
}
