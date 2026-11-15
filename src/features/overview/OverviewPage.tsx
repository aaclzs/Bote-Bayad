import { CircleCheckBig, Droplet, Receipt, TriangleAlert, WifiOff } from 'lucide-react'

import { Gauge } from '@/components/ui/Gauge'
import { KpiCard } from '@/components/ui/KpiCard'
import { OverviewSkeleton } from '@/components/ui/Skeleton'
import { Card } from '@/components/ui/Card'
import { acknowledgeAlert } from '@/lib/mock/actions'
import {
  getDeviceConfig,
  getHourlyToday,
  getKpis,
  isOnline,
  listOpenAlerts,
  listTransactions,
} from '@/lib/mock/queries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import { useMockDb } from '@/lib/mock/useMockDb'
import { formatInteger, formatMl, formatNumber } from '@/lib/format'
import { formatDateTime, formatDuration } from '@/lib/time'
import { useNow } from '@/lib/useNow'
import { useSimulator } from '@/features/simulator/SimulatorProvider'

import { ActivityChart } from './ActivityChart'
import { MachineStatusCard } from './MachineStatusCard'
import { OpenAlertsCard } from './OpenAlertsCard'
import { RecentTransactionsCard } from './RecentTransactionsCard'

const MNL_OFFSET_MS = 8 * 3_600_000

export function OverviewPage() {
  const db = useMockDb()
  const now = useNow(5_000)
  const { seeding } = useSimulator()

  const device = db.devices.find((row) => row.id === MOCK_DEVICE_ID)
  const state = db.deviceStates[MOCK_DEVICE_ID]

  if (seeding) return <OverviewSkeleton />
  if (!device || !state) return null

  const config = getDeviceConfig(db, MOCK_DEVICE_ID)
  const online = isOnline(device.lastSeenAt, db.settings.offline_after_s, now)
  const kpis = getKpis(db, MOCK_DEVICE_ID, 'all')
  const hourly = getHourlyToday(db, MOCK_DEVICE_ID, now)
  const openAlerts = listOpenAlerts(db, MOCK_DEVICE_ID).slice(0, 5)
  const recent = listTransactions(db, MOCK_DEVICE_ID, 10)

  const attempted = kpis.acceptedTotal + kpis.rejectedTotal
  const rejectionRate = attempted === 0 ? 0 : (kpis.rejectedTotal / attempted) * 100
  const water = formatMl(kpis.waterDispensedMl)
  const currentHour = new Date(now + MNL_OFFSET_MS).getUTCHours()

  const offlineSince = device.lastSeenAt
    ? new Date(Date.parse(device.lastSeenAt) + db.settings.offline_after_s * 1000).toISOString()
    : null

  return (
    <div className="flex flex-col gap-5">
      {!online && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-panel border border-warn-border bg-warn-bg px-4 py-3 text-ink"
        >
          <WifiOff aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          <div className="text-caption">
            <p className="font-semibold">
              Machine offline{offlineSince ? ` since ${formatDateTime(offlineSince)}` : ''}
            </p>
            <p className="text-muted">
              Levels and readings below are the last values received before the connection dropped.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-4">
          <MachineStatusCard device={device} state={state} online={online} now={now} />
        </div>

        <div className="xl:col-span-4">
          <Card className="h-full">
            <Gauge
              label="Water jug level"
              value={state.jugLevelPct}
              status={state.jugStatus}
              thresholdPct={config.jug_low_pct}
              thresholdLabel={`Low ${config.jug_low_pct}%`}
              updatedAt={state.levelsUpdatedAt}
              offline={!online}
              detail={
                state.jugWeightG === null
                  ? undefined
                  : `${formatNumber(state.jugWeightG / 1000, 2)} kg remaining`
              }
            />
          </Card>
        </div>

        <div className="xl:col-span-4">
          <Card className="h-full">
            <Gauge
              label="Collection bin level"
              value={state.binLevelPct}
              status={state.binStatus === 'unknown' ? 'unknown' : state.binStatus}
              thresholdPct={config.bin_full_pct}
              thresholdLabel={`Full ${config.bin_full_pct}%`}
              updatedAt={state.levelsUpdatedAt}
              offline={!online}
              estimated
              detail={
                state.binBottleCount === null
                  ? undefined
                  : `${formatInteger(state.binBottleCount)} bottles · ${formatNumber(state.binWeightG, 0)} g`
              }
            />
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Transactions today"
          value={formatInteger(kpis.txToday)}
          icon={Receipt}
          to="/transactions"
          helper={`${formatInteger(kpis.txWeek)} this week · ${formatInteger(kpis.txTotal)} total`}
        />

        <KpiCard
          label="Accepted vs rejected"
          value={formatInteger(kpis.acceptedTotal)}
          unit="accepted"
          icon={CircleCheckBig}
          to="/transactions"
          helper={`${formatInteger(kpis.rejectedTotal)} rejected · ${rejectionRate.toFixed(1)}% rejection rate`}
        />

        <KpiCard
          label="Rejection reasons"
          value={formatInteger(kpis.rejectedTotal)}
          unit="rejected"
          icon={TriangleAlert}
          to="/analytics"
          footer={
            <dl className="grid grid-cols-3 gap-2 border-t border-border pt-2 text-[11.5px]">
              <div>
                <dt className="text-subtle">Non-PET</dt>
                <dd className="tabular font-semibold text-ink">{formatInteger(kpis.rejNonPet)}</dd>
              </div>
              <div>
                <dt className="text-subtle">Liquid</dt>
                <dd className="tabular font-semibold text-ink">{formatInteger(kpis.rejLiquid)}</dd>
              </div>
              <div>
                <dt className="text-subtle">Other</dt>
                <dd className="tabular font-semibold text-ink">{formatInteger(kpis.rejOther)}</dd>
              </div>
            </dl>
          }
        />

        <KpiCard
          label="Water dispensed"
          value={formatNumber(kpis.waterDispensedMl, 0)}
          unit="mL"
          icon={Droplet}
          to="/analytics"
          helper={`${water.l} · ${formatInteger(kpis.completedTotal)} completed bottles`}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <ActivityChart data={hourly} currentHour={currentHour} />
        </div>
        <div className="xl:col-span-4">
          <OpenAlertsCard
            alerts={openAlerts}
            now={now}
            onAcknowledge={(id) => acknowledgeAlert(id, 'Acknowledged from the overview')}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-12">
          <RecentTransactionsCard transactions={recent} now={now} />
        </div>
      </div>

      <p className="text-right text-[11.5px] tabular text-subtle">
        Machine uptime {formatDuration(state.uptimeS)} · levels updated{' '}
        {state.levelsUpdatedAt ? formatDateTime(state.levelsUpdatedAt) : '—'}
      </p>
    </div>
  )
}
