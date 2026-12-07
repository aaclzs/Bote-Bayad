import { WifiOff } from 'lucide-react'

import { formatDateTime, formatRelative } from '@/lib/time'

export interface StaleNoticeProps {
  lastSeenAt: string | null
  offlineAfterS: number
  now: number
  subject?: string
}

export function StaleNotice({ lastSeenAt, offlineAfterS, now, subject = 'Data' }: StaleNoticeProps) {
  if (!lastSeenAt) return null
  const lastSeen = Date.parse(lastSeenAt)
  if (Number.isNaN(lastSeen) || now - lastSeen < offlineAfterS * 1_000) return null

  const offlineSince = new Date(lastSeen + offlineAfterS * 1_000).toISOString()

  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-panel border border-warn-border bg-warn-bg px-4 py-3 text-ink"
    >
      <WifiOff aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
      <div className="text-caption">
        <p className="font-semibold">
          Machine offline since {formatDateTime(offlineSince)}
          <span className="ml-1.5 font-medium text-muted">
            ({formatRelative(offlineSince, new Date(now))})
          </span>
        </p>
        <p className="text-muted">
          {subject} may be stale. The last reading arrived {formatRelative(lastSeenAt, new Date(now))}.
        </p>
      </div>
    </div>
  )
}
