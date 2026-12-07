import { Activity, MessageSquare, Radio, Wifi } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

import { Card } from '@/components/ui/Card'
import { RangeFilter } from '@/components/ui/RangeFilter'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard } from '@/components/ui/StatCard'
import { useSimulator } from '@/features/simulator/SimulatorProvider'
import { formatInteger, formatPercent } from '@/lib/format'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import { useMockDb } from '@/lib/mock/useMockDb'
import { HEALTH_RANGE_OPTIONS, resolveRange, withParams } from '@/lib/range'
import { formatDuration } from '@/lib/time'
import { useNow } from '@/lib/useNow'

import { useHealth } from './api'
import {
  HeartbeatTimelineCard,
  IngestIssuesCard,
  LatencyCard,
  OutagesCard,
  SensorErrorsCard,
  SignalCard,
  SmsReliabilityCard,
  formatLatency,
} from './HealthCards'

function HealthSkeleton() {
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
        <Skeleton className="h-[320px] xl:col-span-5" />
        <Skeleton className="h-[320px] xl:col-span-7" />
        <Skeleton className="h-[360px] xl:col-span-7" />
        <Skeleton className="h-[360px] xl:col-span-5" />
      </div>
    </div>
  )
}

export function SystemHealthPage() {
  const [params, setParams] = useSearchParams()
  const now = useNow(5_000)
  const db = useMockDb()
  const { seeding } = useSimulator()
  const range = resolveRange(params, Date.now(), HEALTH_RANGE_OPTIONS, '7d')
  const device = db.devices.find((row) => row.id === MOCK_DEVICE_ID)

  const health = useHealth(
    range.fromMs,
    range.toMs,
    db.settings.offline_after_s,
    db.settings.heartbeat_s,
  )

  const update = (patch: Record<string, string | null>) => {
    setParams(withParams(params, patch), { replace: true })
  }

  if (seeding) return <HealthSkeleton />

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <RangeFilter
            preset={range.preset}
            from={range.fromDate}
            to={range.toDate}
            options={HEALTH_RANGE_OPTIONS}
            onChange={(next) => update({
              range: next.preset,
              from: next.from ?? null,
              to: next.to ?? null,
            })}
          />

          <p className="ml-auto max-w-xl text-right text-[11.5px] text-muted">
            Uptime is computed for the selected window. Offline gaps longer than{' '}
            <span className="font-semibold text-ink">{db.settings.offline_after_s} s</span> are
            downtime; the expected heartbeat interval is{' '}
            <span className="font-semibold text-ink">{db.settings.heartbeat_s} s</span>.
            {device?.lastSeenAt ? ` Last seen ${formatDuration((now - Date.parse(device.lastSeenAt)) / 1_000)} ago.` : ''}
          </p>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Machine uptime"
          value={formatPercent(health.machine.uptimePct, 2)}
          icon={Activity}
          tone={
            health.machine.uptimePct === null
              ? 'default'
              : health.machine.uptimePct >= 95
                ? 'ok'
                : health.machine.uptimePct >= 80
                  ? 'warn'
                  : 'danger'
          }
          helper={`${formatDuration(health.machine.downtimeS)} downtime · ${formatInteger(health.machine.outageCount)} outages · ${formatInteger(health.machine.heartbeatCount)} heartbeats`}
          hint="Computed from heartbeat occurred_at. The window starts at the first heartbeat, and backfilled heartbeats count, so a Wi-Fi outage with a running machine does not lower machine uptime."
        />
        <StatCard
          label="Dashboard connectivity"
          value={formatPercent(health.connectivity.uptimePct, 2)}
          icon={Wifi}
          tone={
            health.connectivity.uptimePct === null
              ? 'default'
              : health.connectivity.uptimePct >= 95
                ? 'ok'
                : health.connectivity.uptimePct >= 80
                  ? 'warn'
                  : 'danger'
          }
          helper={`${formatDuration(health.connectivity.downtimeS)} without data · ${formatInteger(health.connectivity.outageCount)} gaps`}
          hint="Computed from heartbeat received_at. A store-and-forward backlog lowers connectivity but not machine uptime."
        />
        <StatCard
          label="Network latency p95"
          value={formatLatency(health.networkLatency.p95)}
          icon={Radio}
          helper={`p50 ${formatLatency(health.networkLatency.p50)} · max ${formatLatency(health.networkLatency.max)} · n ${formatInteger(health.networkLatency.n)}`}
          hint="network_latency_ms reported by the Pi in heartbeats. This is the machine's measured round-trip time."
        />
        <StatCard
          label="SMS success"
          value={formatPercent(health.sms.sentRate, 1)}
          icon={MessageSquare}
          tone={
            health.sms.sentRate === null
              ? 'default'
              : health.sms.sentRate >= 95
                ? 'ok'
                : health.sms.sentRate >= 85
                  ? 'warn'
                  : 'danger'
          }
          helper={`${formatInteger(health.sms.sent)} sent · ${formatInteger(health.sms.failed)} failed · ${formatInteger(health.sms.pending)} pending`}
          hint="Sent ÷ (sent + failed). Pending and not-applicable alerts are excluded; offline alerts are N/A."
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <OutagesCard outages={health.outages} gapS={db.settings.offline_after_s} />
        </div>
        <div className="xl:col-span-7">
          <HeartbeatTimelineCard
            timeline={health.heartbeatTimeline}
            fromMs={range.fromMs}
            toMs={range.toMs}
            outages={health.outages}
          />
        </div>

        <div className="xl:col-span-7">
          <LatencyCard
            network={health.networkLatency}
            ingest={health.ingestDelay}
            series={health.networkSeries}
          />
        </div>
        <div className="xl:col-span-5">
          <SignalCard signal={health.signal} />
        </div>

        <div className="xl:col-span-6">
          <SensorErrorsCard groups={health.sensorErrors} total={health.sensorErrorCount} />
        </div>
        <div className="xl:col-span-6">
          <IngestIssuesCard issues={health.ingestIssues} total={health.ingestIssueCount} />
        </div>

        <div className="xl:col-span-12">
          <SmsReliabilityCard sms={health.sms} alertCount={health.alertCount} />
        </div>
      </div>
    </div>
  )
}
