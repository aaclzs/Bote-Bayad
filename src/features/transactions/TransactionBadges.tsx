import { CheckCircle2, CircleSlash, Clock3, XCircle } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import { labelFor } from '@/lib/format'
import type { FinalStatus, ValidationResult } from '@/lib/mock/types'
import type { TransactionDisplayStatus } from '@/lib/mock/transactionQueries'

const STATUS_TONE: Record<FinalStatus | 'incomplete', 'ok' | 'warn' | 'danger' | 'info' | 'neutral'> = {
  completed: 'ok',
  rejected: 'warn',
  in_progress: 'info',
  incomplete: 'warn',
  cancelled_user: 'neutral',
  cancelled_timeout: 'neutral',
  cancelled_other: 'neutral',
  dispense_error: 'danger',
}

export function ResultBadge({ result }: { result: ValidationResult | null }) {
  if (result === 'accepted') {
    return (
      <Badge tone="ok" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
        Accepted
      </Badge>
    )
  }
  if (result === 'rejected') {
    return (
      <Badge tone="warn" icon={<XCircle className="h-3.5 w-3.5" />}>
        Rejected
      </Badge>
    )
  }
  return (
    <Badge tone="neutral" icon={<CircleSlash className="h-3.5 w-3.5" />}>
      Pending
    </Badge>
  )
}

export function StatusBadge({ status }: { status: TransactionDisplayStatus }) {
  const icon = status === 'completed' ? (
    <CheckCircle2 className="h-3.5 w-3.5" />
  ) : status === 'rejected' ? (
    <XCircle className="h-3.5 w-3.5" />
  ) : status === 'dispense_error' ? (
    <XCircle className="h-3.5 w-3.5" />
  ) : status === 'in_progress' || status === 'incomplete' ? (
    <Clock3 className="h-3.5 w-3.5" />
  ) : undefined

  return (
    <Badge tone={STATUS_TONE[status]} icon={icon}>
      {status === 'incomplete' ? 'Incomplete' : labelFor('finalStatus', status)}
    </Badge>
  )
}
