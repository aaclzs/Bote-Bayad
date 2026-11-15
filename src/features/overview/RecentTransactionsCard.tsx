import { CheckCircle2, CircleSlash, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { labelFor } from '@/lib/format'
import { formatDateTime, formatRelative } from '@/lib/time'
import type { FinalStatus, Transaction } from '@/lib/mock/types'

const STATUS_TONE: Record<FinalStatus, 'ok' | 'warn' | 'danger' | 'info' | 'neutral'> = {
  completed: 'ok',
  rejected: 'warn',
  in_progress: 'info',
  cancelled_user: 'neutral',
  cancelled_timeout: 'neutral',
  cancelled_other: 'neutral',
  dispense_error: 'danger',
}

export function RecentTransactionsCard({
  transactions,
  now,
}: {
  transactions: Transaction[]
  now: number
}) {
  return (
    <Card
      title="Recent transactions"
      action={
        <Link to="/transactions" className="text-caption font-semibold text-blue-600 hover:underline">
          View all
        </Link>
      }
      padded={false}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-surface-soft text-left text-table-head uppercase text-muted">
              <th className="px-5 py-2.5 font-semibold">Time</th>
              <th className="px-3 py-2.5 font-semibold">Result</th>
              <th className="px-3 py-2.5 font-semibold">Reason</th>
              <th className="px-3 py-2.5 font-semibold">Temperature</th>
              <th className="px-3 py-2.5 text-right font-semibold">Dispensed</th>
              <th className="px-5 py-2.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((txn) => (
              <tr key={txn.id} className="border-t border-border transition-colors hover:bg-blue-50/50">
                <td className="whitespace-nowrap px-5 py-3">
                  <span className="block text-[13px] tabular text-ink">{formatDateTime(txn.startedAt)}</span>
                  <span className="block text-[11.5px] text-subtle">
                    {formatRelative(txn.startedAt, new Date(now))}
                  </span>
                </td>
                <td className="px-3 py-3">
                  {txn.validationResult === 'accepted' ? (
                    <Badge tone="ok" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                      Accepted
                    </Badge>
                  ) : txn.validationResult === 'rejected' ? (
                    <Badge tone="warn" icon={<XCircle className="h-3.5 w-3.5" />}>
                      Rejected
                    </Badge>
                  ) : (
                    <Badge tone="neutral" icon={<CircleSlash className="h-3.5 w-3.5" />}>
                      Pending
                    </Badge>
                  )}
                </td>
                <td className="px-3 py-3 text-[13px] text-ink">
                  {txn.rejectReason ? labelFor('rejectReason', txn.rejectReason) : '—'}
                </td>
                <td className="px-3 py-3 text-[13px] text-ink">
                  {txn.temperature ? labelFor('temperature', txn.temperature) : '—'}
                </td>
                <td className="px-3 py-3 text-right text-[13px] tabular text-ink">
                  {txn.dispensedMl === null ? '—' : `${Math.round(txn.dispensedMl)} mL`}
                </td>
                <td className="px-5 py-3">
                  <Badge tone={STATUS_TONE[txn.finalStatus]}>
                    {labelFor('finalStatus', txn.finalStatus)}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
