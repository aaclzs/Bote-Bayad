import { Button } from '@/components/ui/Button'
import { Drawer } from '@/components/ui/Drawer'
import { formatNumber, labelFor } from '@/lib/format'
import type { Transaction } from '@/lib/mock/types'
import type { TransactionDisplayStatus, TimelineStep } from '@/lib/mock/transactionQueries'
import { formatDateTime } from '@/lib/time'

import { ResultBadge, StatusBadge } from './TransactionBadges'

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-subtle">{label}</dt>
      <dd className="truncate text-[13px] font-semibold tabular text-ink">{value}</dd>
    </div>
  )
}

function ml(value: number | null): string {
  return value === null ? '—' : `${value.toFixed(1)} mL`
}

export function TransactionDrawer({
  transaction,
  status,
  steps,
  onClose,
}: {
  transaction: Transaction
  status: TransactionDisplayStatus
  steps: TimelineStep[]
  onClose: () => void
}) {
  return (
    <Drawer
      title={`Transaction ${transaction.txnId}`}
      description={`Started ${formatDateTime(transaction.startedAt)} · ${labelFor('phase', transaction.phase)} phase`}
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <ResultBadge result={transaction.validationResult} />
        <StatusBadge status={status} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-panel border border-border bg-surface-soft p-4">
        <Detail label="Detection class" value={transaction.detectionClass ?? '—'} />
        <Detail
          label="Confidence"
          value={
            transaction.detectionConfidence === null
              ? '—'
              : `${(transaction.detectionConfidence * 100).toFixed(1)}%`
          }
        />
        <Detail label="Weight" value={transaction.weightG === null ? '—' : `${transaction.weightG.toFixed(1)} g`} />
        <Detail
          label="Temperature"
          value={transaction.temperature ? labelFor('temperature', transaction.temperature) : '—'}
        />
        <Detail label="Credit" value={ml(transaction.creditMl)} />
        <Detail label="Dispensed" value={ml(transaction.dispensedMl)} />
        <Detail
          label="Validation latency"
          value={
            transaction.validationLatencyMs === null
              ? '—'
              : `${formatNumber(transaction.validationLatencyMs, 0)} ms`
          }
        />
        <Detail label="Completed" value={transaction.completedAt ? formatDateTime(transaction.completedAt) : '—'} />
        <Detail
          label="Expected (lab)"
          value={transaction.expectedOutcome ? transaction.expectedOutcome.replaceAll('_', ' ') : '—'}
        />
        <Detail label="Measured (lab)" value={ml(transaction.measuredMl)} />
      </dl>

      {transaction.labNote && (
        <p className="mt-3 rounded-panel border border-border bg-surface-soft px-3 py-2 text-caption text-muted">
          {transaction.labNote}
        </p>
      )}

      <h3 className="mt-5 text-[13px] font-semibold text-strong">Event timeline</h3>
      <p className="mt-0.5 text-[11.5px] text-subtle">All times are Asia/Manila.</p>

      {steps.length === 0 ? (
        <p className="mt-4 text-caption text-muted">No events were stored for this transaction.</p>
      ) : (
        <ol className="mt-4 flex flex-col">
          {steps.map((step, index) => (
            <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute left-[5px] top-3 h-full w-px bg-blue-200"
                />
              )}
              <span
                aria-hidden="true"
                className={
                  step.pending
                    ? 'relative mt-1 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-blue-300 bg-surface'
                    : 'relative mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-600'
                }
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[13px] font-semibold text-ink">{step.label}</p>
                  <p className="text-[11.5px] tabular text-subtle">
                    {step.at ? formatDateTime(step.at) : 'Pending'}
                  </p>
                </div>
                {step.summary && <p className="mt-0.5 text-caption text-muted">{step.summary}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Drawer>
  )
}
