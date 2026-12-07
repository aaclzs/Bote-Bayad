import { Skeleton } from '@/components/ui/Skeleton'
import { StaleNotice } from '@/components/ui/StaleNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { useSimulator } from '@/features/simulator/SimulatorProvider'
import { EXPORT_DATASETS } from '@/lib/mock/exportQueries'
import { isOnline } from '@/lib/mock/queries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import { useMockDb } from '@/lib/mock/useMockDb'
import { useNow } from '@/lib/useNow'

import { ExportCard } from './ExportCard'

function ExportSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 7 }, (_, index) => (
        <Skeleton key={index} className="h-[310px]" />
      ))}
    </div>
  )
}

export function ExportPage() {
  const db = useMockDb()
  const now = useNow(15_000)
  const { seeding } = useSimulator()
  const { session } = useAuth()
  const actor = session?.userId ?? 'mock-admin-0001'

  const device = db.devices.find((row) => row.id === MOCK_DEVICE_ID)
  const online = isOnline(device?.lastSeenAt ?? null, db.settings.offline_after_s, now)

  return (
    <div className="flex flex-col gap-5">
      {!online && (
        <StaleNotice
          lastSeenAt={device?.lastSeenAt ?? null}
          offlineAfterS={db.settings.offline_after_s}
          now={now}
          subject="Export data"
        />
      )}

      <div className="card px-5 py-4">
        <p className="text-[13px] font-semibold text-strong">Datasets for the thesis</p>
        <p className="mt-1 text-caption text-muted">
          Each dataset has its own range and phase. Files are generated in the browser from the
          current data, in rows of 1,000. Every export is recorded in the audit log.
        </p>
      </div>

      {seeding ? (
        <ExportSkeleton />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {EXPORT_DATASETS.map((dataset) => (
            <ExportCard key={dataset.id} dataset={dataset} db={db} actor={actor} />
          ))}
        </div>
      )}
    </div>
  )
}
