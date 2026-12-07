import { CircleCheckBig, Droplet, Gauge, Receipt, Timer } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

import { Card } from '@/components/ui/Card'
import { RangeFilter } from '@/components/ui/RangeFilter'
import { Segmented } from '@/components/ui/Segmented'
import { Skeleton } from '@/components/ui/Skeleton'
import { StaleNotice } from '@/components/ui/StaleNotice'
import { StatCard } from '@/components/ui/StatCard'
import { useSimulator } from '@/features/simulator/SimulatorProvider'
import { formatInteger, formatMl, formatNumber, formatPercent } from '@/lib/format'
import { isOnline } from '@/lib/mock/queries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import type { Phase } from '@/lib/mock/types'
import { useMockDb } from '@/lib/mock/useMockDb'
import {
  RANGE_OPTIONS,
  readEnum,
  resolveRange,
  withParams,
} from '@/lib/range'
import { useNow } from '@/lib/useNow'

import { useAnalytics } from './api'
import {
  ConfidenceChartCard,
  LatencyHistogramCard,
  LatencyTrendChartCard,
  PeakHoursChartCard,
  RejectionChartCard,
  TemperatureChartCard,
  TrendChartCard,
  WaterChartCard,
} from './charts'

const PHASE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'lab', label: 'Lab' },
  { value: 'pilot', label: 'Pilot' },
] as const

function AnalyticsSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-[92px]" />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-[118px]" />
        <Skeleton className="h-[118px]" />
        <Skeleton className="h-[118px]" />
        <Skeleton className="h-[118px]" />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Skeleton className="h-[340px] xl:col-span-8" />
        <Skeleton className="h-[340px] xl:col-span-4" />
        <Skeleton className="h-[320px] xl:col-span-4" />
        <Skeleton className="h-[320px] xl:col-span-8" />
      </div>
    </div>
  )
}

export function AnalyticsPage() {
  const [params, setParams] = useSearchParams()
  const now = useNow(30_000)
  const db = useMockDb()
  const { seeding } = useSimulator()
  const range = resolveRange(params, Date.now())
  const phase = readEnum<Phase | 'all'>(params, 'phase', ['all', 'lab', 'pilot'], 'all')

  const data = useAnalytics({ fromMs: range.fromMs, toMs: range.toMs, phase })
  const device = db.devices.find((row) => row.id === MOCK_DEVICE_ID)
  const online = isOnline(device?.lastSeenAt ?? null, db.settings.offline_after_s, now)

  const update = (patch: Record<string, string | null>) => {
    setParams(withParams(params, patch), { replace: true })
  }

  const water = formatMl(data.summary.dispensedMl)
  const noTransactions = data.summary.txCount === 0
  const noWater = data.water.every((point) => point.dispensedMl === 0)
  const noConfidence = data.confidence.every((point) => point.total === 0)

  if (seeding) return <AnalyticsSkeleton />

  return (
    <div className="flex flex-col gap-5">
      {!online && (
        <StaleNotice
          lastSeenAt={device?.lastSeenAt ?? null}
          offlineAfterS={db.settings.offline_after_s}
          now={now}
          subject="Analytics data"
        />
      )}

      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <RangeFilter
            preset={range.preset}
            from={range.fromDate}
            to={range.toDate}
            options={RANGE_OPTIONS}
            onChange={(next) => update({
              range: next.preset,
              from: next.from ?? null,
              to: next.to ?? null,
            })}
          />

          <Segmented<'all' | Phase>
            label="Phase"
            value={phase}
            options={PHASE_OPTIONS}
            onChange={(value) => update({ phase: value === 'all' ? null : value })}
          />

          <p className="ml-auto max-w-md text-right text-[11.5px] text-muted">
            The range and phase apply to every widget on this page. Times and day boundaries are
            Asia/Manila; the week starts on Monday.
          </p>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Transactions"
          value={formatInteger(data.summary.txCount)}
          icon={Receipt}
          helper="One bottle submission attempt"
          hint="A transaction is one bottle submission attempt, accepted or rejected."
        />
        <StatCard
          label="Acceptance rate"
          value={formatPercent(data.summary.acceptanceRate, 1)}
          icon={CircleCheckBig}
          tone={data.summary.acceptanceRate !== null && data.summary.acceptanceRate >= 60 ? 'ok' : 'default'}
          helper={`${formatInteger(data.summary.accepted)} accepted · ${formatInteger(data.summary.rejected)} rejected`}
          hint="Accepted ÷ (accepted + rejected) in the selected range and phase."
        />
        <StatCard
          label="Water dispensed"
          value={formatNumber(data.summary.dispensedMl, 0)}
          unit="mL"
          icon={Droplet}
          helper={`${water.l} · ${formatInteger(data.summary.completed)} completed bottles`}
          hint="Sum of dispensed_ml for completed transactions, measured by the flow sensor."
        />
        <StatCard
          label="Validation latency p95"
          value={formatNumber(data.summary.latency.p95, 0)}
          unit="ms"
          icon={Timer}
          helper={`p50 ${formatNumber(data.summary.latency.p50, 0)} ms · n ${formatInteger(data.summary.latency.n)}`}
          hint="Validation latency is measured on the machine from bottle-inserted to the accept/reject decision."
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <TrendChartCard
            daily={data.trendDaily}
            hourly={data.trendHourly}
            empty={noTransactions}
          />
        </div>
        <div className="xl:col-span-4">
          <RejectionChartCard points={data.rejections} empty={data.summary.rejected === 0} />
        </div>

        <div className="xl:col-span-4">
          <TemperatureChartCard temperature={data.temperature} empty={data.temperature.total === 0} />
        </div>
        <div className="xl:col-span-8">
          <WaterChartCard water={data.water} empty={noWater} />
        </div>

        <div className="xl:col-span-12">
          <PeakHoursChartCard hourly={data.hourly} empty={noTransactions} />
        </div>

        <div className="xl:col-span-8">
          <LatencyTrendChartCard series={data.latencySeries} empty={data.summary.latency.n === 0} />
        </div>
        <div className="xl:col-span-4">
          <LatencyHistogramCard histogram={data.latencyHistogram} empty={data.summary.latency.n === 0} />
        </div>

        <div className="xl:col-span-12">
          <ConfidenceChartCard confidence={data.confidence} empty={noConfidence} />
        </div>
      </div>

      <p className="flex items-center justify-end gap-1.5 text-[11.5px] text-subtle">
        <Gauge aria-hidden="true" className="h-3.5 w-3.5" />
        Dates show local days; hourly charts use Asia/Manila hours.
      </p>
    </div>
  )
}
