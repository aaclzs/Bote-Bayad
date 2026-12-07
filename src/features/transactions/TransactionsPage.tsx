import { Download, FilterX, TriangleAlert, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Pagination } from '@/components/ui/Pagination'
import { RangeFilter } from '@/components/ui/RangeFilter'
import { Select } from '@/components/ui/Select'
import { StaleNotice } from '@/components/ui/StaleNotice'
import { TableSkeleton } from '@/components/ui/TableSkeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { useSimulator } from '@/features/simulator/SimulatorProvider'
import { csvFilename, downloadCsv, toCsvFile } from '@/lib/csv'
import { formatInteger, formatNumber, labelFor } from '@/lib/format'
import { recordExport } from '@/lib/mock/actions'
import { isOnline } from '@/lib/mock/queries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import {
  isClockSkew,
  TRANSACTION_CSV_COLUMNS,
  transactionDisplayStatus,
  transactionTimeline,
  type TransactionFilters,
} from '@/lib/mock/transactionQueries'
import type { FinalStatus, Phase, RejectReason, Temperature, ValidationResult } from '@/lib/mock/types'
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

import { useTransactionRows } from './api'
import { ResultBadge, StatusBadge } from './TransactionBadges'
import { TransactionDrawer } from './TransactionDrawer'

const RESULT_OPTIONS = [
  { value: 'all', label: 'All results' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
] as const

const REASON_OPTIONS = [
  { value: 'all', label: 'All reasons' },
  { value: 'non_pet', label: 'Non-PET' },
  { value: 'liquid_inside', label: 'Liquid inside' },
  { value: 'other', label: 'Other' },
] as const

const TEMPERATURE_OPTIONS = [
  { value: 'all', label: 'All temperatures' },
  { value: 'room', label: 'Room' },
  { value: 'cold', label: 'Cold' },
] as const

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled_user', label: 'Cancelled by user' },
  { value: 'cancelled_timeout', label: 'Cancelled (timeout)' },
  { value: 'cancelled_other', label: 'Cancelled (other)' },
  { value: 'dispense_error', label: 'Dispense error' },
] as const

const PHASE_OPTIONS = [
  { value: 'all', label: 'All phases' },
  { value: 'lab', label: 'Lab' },
  { value: 'pilot', label: 'Pilot' },
] as const

const FINAL_STATUSES: readonly FinalStatus[] = [
  'in_progress',
  'rejected',
  'completed',
  'cancelled_user',
  'cancelled_timeout',
  'cancelled_other',
  'dispense_error',
]

export function TransactionsPage() {
  const [params, setParams] = useSearchParams()
  const now = useNow(15_000)
  const db = useMockDb()
  const { seeding } = useSimulator()
  const { session } = useAuth()
  const range = resolveRange(params, Date.now())

  const result = readEnum<ValidationResult | 'all'>(params, 'result', ['all', 'accepted', 'rejected'], 'all')
  const rejectReason = readEnum<RejectReason | 'all'>(params, 'reason', ['all', 'non_pet', 'liquid_inside', 'other'], 'all')
  const temperature = readEnum<Temperature | 'all'>(params, 'temp', ['all', 'room', 'cold'], 'all')
  const finalStatus = readEnum<FinalStatus | 'all'>(params, 'status', ['all', ...FINAL_STATUSES], 'all')
  const phase = readEnum<Phase | 'all'>(params, 'phase', ['all', 'lab', 'pilot'], 'all')
  const pageSize = readPageSize(params)

  const filters: TransactionFilters = {
    fromMs: range.fromMs,
    toMs: range.toMs,
    phase,
    result,
    rejectReason,
    temperature,
    finalStatus,
  }

  const allRows = useTransactionRows(filters)
  const pageCount = Math.max(1, Math.ceil(allRows.length / pageSize))
  const page = Math.min(readPage(params), pageCount)
  const rows = allRows.slice((page - 1) * pageSize, page * pageSize)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = selectedId ? allRows.find((txn) => txn.id === selectedId) ?? null : null
  const steps = useMemo(
    () => (selected ? transactionTimeline(db, MOCK_DEVICE_ID, selected) : []),
    [db, selected],
  )

  const device = db.devices.find((row) => row.id === MOCK_DEVICE_ID)
  const online = isOnline(device?.lastSeenAt ?? null, db.settings.offline_after_s, now)

  const update = (patch: Record<string, string | null>) => {
    setParams(withParams(params, patch), { replace: true })
  }

  const onRangeChange = (next: { preset: typeof range.preset; from?: string; to?: string }) => {
    update({
      range: next.preset,
      from: next.from ?? null,
      to: next.to ?? null,
      page: null,
    })
  }

  const chips: Array<{ key: string; label: string; clear: () => void }> = []
  if (range.preset === 'custom') {
    chips.push({
      key: 'range',
      label: `Range: ${range.label}`,
      clear: () => update({ range: null, from: null, to: null, page: null }),
    })
  }
  if (result !== 'all') {
    chips.push({
      key: 'result',
      label: `Result: ${labelFor('validationResult', result)}`,
      clear: () => update({ result: null, page: null }),
    })
  }
  if (rejectReason !== 'all') {
    chips.push({
      key: 'reason',
      label: `Reason: ${labelFor('rejectReason', rejectReason)}`,
      clear: () => update({ reason: null, page: null }),
    })
  }
  if (temperature !== 'all') {
    chips.push({
      key: 'temp',
      label: `Temperature: ${labelFor('temperature', temperature)}`,
      clear: () => update({ temp: null, page: null }),
    })
  }
  if (finalStatus !== 'all') {
    chips.push({
      key: 'status',
      label: `Status: ${labelFor('finalStatus', finalStatus)}`,
      clear: () => update({ status: null, page: null }),
    })
  }
  if (phase !== 'all') {
    chips.push({
      key: 'phase',
      label: `Phase: ${labelFor('phase', phase)}`,
      clear: () => update({ phase: null, page: null }),
    })
  }

  const exportCsv = () => {
    if (allRows.length === 0) return
    downloadCsv(
      csvFilename('transactions', new Date(range.fromMs), new Date(range.toMs)),
      toCsvFile(allRows, TRANSACTION_CSV_COLUMNS),
    )
    recordExport(
      'transactions',
      range.fromIso,
      range.toIso,
      allRows.length,
      session?.userId ?? 'mock-admin-0001',
    )
  }

  const reset = () => setParams(withParams(params, {
    range: null,
    from: null,
    to: null,
    result: null,
    reason: null,
    temp: null,
    status: null,
    phase: null,
    page: null,
  }), { replace: true })

  return (
    <div className="flex flex-col gap-5">
      {!online && (
        <StaleNotice
          lastSeenAt={device?.lastSeenAt ?? null}
          offlineAfterS={db.settings.offline_after_s}
          now={now}
          subject="Transaction data"
        />
      )}

      <Card>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <RangeFilter
              preset={range.preset}
              from={range.fromDate}
              to={range.toDate}
              options={RANGE_OPTIONS}
              onChange={onRangeChange}
            />

            <Select
              label="Result"
              value={result}
              options={RESULT_OPTIONS}
              onChange={(event) => update({ result: event.target.value === 'all' ? null : event.target.value, page: null })}
              containerClassName="w-[150px]"
            />
            <Select
              label="Reject reason"
              value={rejectReason}
              options={REASON_OPTIONS}
              onChange={(event) => update({ reason: event.target.value === 'all' ? null : event.target.value, page: null })}
              containerClassName="w-[160px]"
            />
            <Select
              label="Temperature"
              value={temperature}
              options={TEMPERATURE_OPTIONS}
              onChange={(event) => update({ temp: event.target.value === 'all' ? null : event.target.value, page: null })}
              containerClassName="w-[170px]"
            />
            <Select
              label="Final status"
              value={finalStatus}
              options={STATUS_OPTIONS}
              onChange={(event) => update({ status: event.target.value === 'all' ? null : event.target.value, page: null })}
              containerClassName="w-[170px]"
            />
            <Select
              label="Phase"
              value={phase}
              options={PHASE_OPTIONS}
              onChange={(event) => update({ phase: event.target.value === 'all' ? null : event.target.value, page: null })}
              containerClassName="w-[130px]"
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
                disabled={chips.length === 0}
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
        title="Transaction log"
        description={`${formatInteger(allRows.length)} matching transactions · ${range.label}`}
        padded={false}
      >
        {seeding ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No data yet"
            description={
              allRows.length === 0
                ? 'No transactions match these filters. Adjust the range or clear a filter.'
                : 'No rows on this page.'
            }
          />
        ) : (
          <>
            <div className="max-h-[660px] overflow-auto">
              <table className="w-full min-w-[1380px] border-collapse text-sm" aria-label="Transactions">
                <thead className="sticky top-0 z-10 bg-surface-soft text-left text-table-head uppercase text-muted">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Time</th>
                    <th className="px-3 py-2.5 font-semibold">Transaction ID</th>
                    <th className="px-3 py-2.5 font-semibold">Result</th>
                    <th className="px-3 py-2.5 font-semibold">Reject reason</th>
                    <th className="px-3 py-2.5 font-semibold">Detection class</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Confidence</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Weight (g)</th>
                    <th className="px-3 py-2.5 font-semibold">Temperature</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Credit (mL)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Dispensed (mL)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Validation latency (ms)</th>
                    <th className="px-3 py-2.5 font-semibold">Final status</th>
                    <th className="px-5 py-2.5 font-semibold">Phase</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((txn) => {
                    const status = transactionDisplayStatus(txn, now)
                    const skew = isClockSkew(txn, now)
                    return (
                      <tr
                        key={txn.id}
                        tabIndex={0}
                        aria-label={`Open transaction ${txn.txnId}`}
                        onClick={(event) => {
                          event.currentTarget.focus()
                          setSelectedId(txn.id)
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            setSelectedId(txn.id)
                          }
                        }}
                        className="cursor-pointer border-t border-border transition-colors hover:bg-blue-50/50 focus-visible:bg-blue-50 focus-visible:outline-none"
                      >
                        <td className="whitespace-nowrap px-5 py-3">
                          <span className="block text-[13px] tabular text-ink">{formatDateTime(txn.startedAt)}</span>
                          {skew ? (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-warn">
                              <TriangleAlert aria-hidden="true" className="h-3 w-3" />
                              Clock skew
                            </span>
                          ) : (
                            <span className="block text-[11.5px] text-subtle">
                              {formatRelative(txn.startedAt, new Date(now))}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono text-[11.5px] text-ink">{txn.txnId}</td>
                        <td className="px-3 py-3">
                          <ResultBadge result={txn.validationResult} />
                        </td>
                        <td className="px-3 py-3 text-[13px] text-ink">
                          {txn.rejectReason ? labelFor('rejectReason', txn.rejectReason) : '—'}
                        </td>
                        <td className="px-3 py-3 text-[13px] text-ink">{txn.detectionClass ?? '—'}</td>
                        <td className="px-3 py-3 text-right text-[13px] tabular text-ink">
                          {txn.detectionConfidence === null ? '—' : `${(txn.detectionConfidence * 100).toFixed(1)}%`}
                        </td>
                        <td className="px-3 py-3 text-right text-[13px] tabular text-ink">
                          {txn.weightG === null ? '—' : `${formatNumber(txn.weightG, 1)} g`}
                        </td>
                        <td className="px-3 py-3 text-[13px] text-ink">
                          {txn.temperature ? labelFor('temperature', txn.temperature) : '—'}
                        </td>
                        <td className="px-3 py-3 text-right text-[13px] tabular text-ink">
                          {txn.creditMl === null ? '—' : `${formatInteger(txn.creditMl)} mL`}
                        </td>
                        <td className="px-3 py-3 text-right text-[13px] tabular text-ink">
                          {txn.dispensedMl === null ? '—' : `${formatNumber(txn.dispensedMl, 1)} mL`}
                        </td>
                        <td className="px-3 py-3 text-right text-[13px] tabular text-ink">
                          {txn.validationLatencyMs === null ? '—' : `${formatInteger(txn.validationLatencyMs)} ms`}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={status} />
                        </td>
                        <td className="px-5 py-3 text-[13px] text-ink">{labelFor('phase', txn.phase)}</td>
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

      {selected && (
        <TransactionDrawer
          transaction={selected}
          status={transactionDisplayStatus(selected, now)}
          steps={steps}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}
