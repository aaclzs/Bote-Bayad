import { useMemo } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { MiniTable } from '@/components/ui/MiniTable'
import { CHART_AXIS_TICK, CHART_COLORS, CHART_GRID_STROKE, CHART_TOOLTIP_STYLE } from '@/lib/chart'
import { formatInteger, formatNumber, formatPercent } from '@/lib/format'
import type {
  HeartbeatTimeline,
  IngestIssue,
  LatencyStats,
  NetworkPoint,
  Outage,
  SensorErrorGroup,
  SignalPoint,
} from '@/lib/mock/healthQueries'
import type { SmsStats } from '@/lib/mock/alertQueries'
import { formatDateTime, formatDuration } from '@/lib/time'

export function formatLatency(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—'
  const absolute = Math.abs(ms)
  if (absolute >= 60_000) return formatDuration(ms / 1_000)
  if (absolute >= 1_000) return `${formatNumber(ms / 1_000, 2)} s`
  return `${formatNumber(ms, 0)} ms`
}

function LatencyBlock({
  title,
  description,
  stats,
}: {
  title: string
  description: string
  stats: LatencyStats
}) {
  return (
    <div className="rounded-panel border border-border bg-surface-soft p-3">
      <p className="text-[12.5px] font-semibold text-ink">{title}</p>
      <p className="mt-0.5 text-[11.5px] text-muted">{description}</p>
      <dl className="mt-2 grid grid-cols-3 gap-2">
        <div>
          <dt className="text-[10.5px] font-medium uppercase tracking-wide text-subtle">p50</dt>
          <dd className="text-[13px] font-semibold tabular text-ink">{formatLatency(stats.p50)}</dd>
        </div>
        <div>
          <dt className="text-[10.5px] font-medium uppercase tracking-wide text-subtle">p95</dt>
          <dd className="text-[13px] font-semibold tabular text-ink">{formatLatency(stats.p95)}</dd>
        </div>
        <div>
          <dt className="text-[10.5px] font-medium uppercase tracking-wide text-subtle">max</dt>
          <dd className="text-[13px] font-semibold tabular text-ink">{formatLatency(stats.max)}</dd>
        </div>
      </dl>
      <p className="mt-1.5 text-[11px] text-subtle">n = {formatInteger(stats.n)} samples</p>
    </div>
  )
}

export function OutagesCard({ outages, gapS }: { outages: Outage[]; gapS: number }) {
  return (
    <Card
      title="Outages"
      description={`Heartbeat gaps longer than ${gapS} s, including any gap before the first heartbeat`}
      padded={false}
      className="h-full"
    >
      {outages.length === 0 ? (
        <EmptyState title="No outages in this range" description="The machine kept sending heartbeats." />
      ) : (
        <div className="max-h-[290px] overflow-auto">
          <MiniTable
            columns={[
              { label: 'Start' },
              { label: 'End' },
              { label: 'Duration', align: 'right' },
            ]}
            rows={outages.map((outage) => [
              formatDateTime(outage.start),
              formatDateTime(outage.end),
              formatDuration(outage.durationS),
            ])}
          />
        </div>
      )}
    </Card>
  )
}

export function HeartbeatTimelineCard({
  timeline,
  fromMs,
  toMs,
  outages,
}: {
  timeline: HeartbeatTimeline
  fromMs: number
  toMs: number
  outages: Outage[]
}) {
  const { presentPath, missingPath, strokeWidth, outageRects } = useMemo(() => {
    const { slots } = timeline
    const slotWidth = slots.length > 0 ? 1000 / slots.length : 1
    let present = ''
    let missing = ''
    for (let index = 0; index < slots.length; index += 1) {
      const x = (index * slotWidth).toFixed(2)
      const segment = `M${x},0 L${x},14 `
      if (slots[index].present) present += segment
      else missing += segment
    }
    const width = Math.min(1.5, Math.max(0.35, slotWidth * 0.55))
    const rects = outages
      .map((outage) => {
        const start = Date.parse(outage.start)
        const end = Date.parse(outage.end)
        const x1 = ((start - fromMs) / (toMs - fromMs)) * 1000
        const x2 = ((end - fromMs) / (toMs - fromMs)) * 1000
        return { x: Math.max(0, x1), width: Math.max(0, x2 - x1) }
      })
      .filter((rect) => rect.width > 0)
    return { presentPath: present, missingPath: missing, strokeWidth: width, outageRects: rects }
  }, [timeline, fromMs, toMs, outages])

  if (timeline.presentCount === 0) {
    return (
      <Card title="Heartbeat timeline" className="h-full">
        <EmptyState title="No heartbeats in this range" description="Nothing was received from the machine." />
      </Card>
    )
  }

  return (
    <Card
      title="Heartbeat timeline"
      description={`Expected interval: ${timeline.expectedIntervalS} s`}
      className="h-full"
    >
      <svg
        viewBox="0 0 1000 14"
        preserveAspectRatio="none"
        role="img"
        aria-label={`${timeline.presentCount} of ${timeline.slotCount} heartbeat slots received`}
        className="h-4 w-full rounded-full bg-blue-50"
      >
        {outageRects.map((rect, index) => (
          <rect key={index} x={rect.x} y={0} width={rect.width} height={14} fill="var(--danger-bg)" />
        ))}
        <path d={missingPath} stroke="var(--danger)" strokeOpacity={0.5} strokeWidth={strokeWidth} />
        <path d={presentPath} stroke="var(--blue-500)" strokeWidth={strokeWidth} />
      </svg>

      <div className="mt-2 flex items-center justify-between text-[11px] tabular text-subtle">
        <span>{formatDateTime(new Date(fromMs).toISOString())}</span>
        <span>{formatDateTime(new Date(toMs).toISOString())}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-[11.5px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-blue-500" />
          Received
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-danger" />
          Missing
        </span>
        <span className="ml-auto tabular">
          {formatInteger(timeline.presentCount)} / {formatInteger(timeline.slotCount)} marks
        </span>
      </div>

      <p className="mt-2 text-[11.5px] text-subtle">
        {timeline.slotSeconds > timeline.expectedIntervalS
          ? `Each mark covers about ${formatDuration(timeline.slotSeconds)} (aggregated from ${timeline.expectedIntervalS} s intervals).`
          : `One mark per ${timeline.expectedIntervalS} s interval.`}
      </p>
    </Card>
  )
}

export function LatencyCard({
  network,
  ingest,
  series,
}: {
  network: LatencyStats
  ingest: LatencyStats
  series: NetworkPoint[]
}) {
  const hasSeries = series.some((point) => point.n > 0)
  const empty = network.n === 0 && ingest.n === 0

  return (
    <Card
      title="Communication latency"
      description="Round-trip latency reported by the machine and store-and-forward delay"
      className="h-full"
    >
      {empty ? (
        <EmptyState title="No latency data" description="No heartbeat carried a latency sample." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <LatencyBlock
              title="Network latency"
              description="network_latency_ms reported in heartbeats"
              stats={network}
            />
            <LatencyBlock
              title="Ingest delay"
              description="received_at minus occurred_at; a long delay reveals a queue backlog"
              stats={ingest}
            />
          </div>

          {hasSeries && (
            <div className="mt-4 h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 8, right: 6, bottom: 0, left: -16 }}>
                  <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} strokeDasharray="4 4" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    minTickGap={28}
                    tick={CHART_AXIS_TICK}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={50}
                    tick={CHART_AXIS_TICK}
                    tickFormatter={(value) => formatNumber(Number(value), 0)}
                  />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                  <Line
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="p50"
                    name="p50 (ms)"
                    stroke={CHART_COLORS.accepted}
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls={false}
                  />
                  <Line
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="p95"
                    name="p95 (ms)"
                    stroke={CHART_COLORS.periwinkle}
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

export function SignalCard({ signal }: { signal: SignalPoint[] }) {
  const hasSignal = signal.some((point) => point.wifi !== null || point.gsm !== null)

  return (
    <Card
      title="Signal strength"
      description="Wi-Fi RSSI and GSM index from heartbeats. Missing samples leave gaps."
      className="h-full"
    >
      {!hasSignal ? (
        <EmptyState title="No signal samples" description="No heartbeat carried a signal reading." />
      ) : (
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={signal} margin={{ top: 8, right: 6, bottom: 0, left: -20 }}>
              <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} strokeDasharray="4 4" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                minTickGap={28}
                tick={CHART_AXIS_TICK}
              />
              <YAxis
                yAxisId="wifi"
                tickLine={false}
                axisLine={false}
                width={48}
                tick={CHART_AXIS_TICK}
                tickFormatter={(value) => `${formatNumber(Number(value), 0)}`}
              />
              <YAxis
                yAxisId="gsm"
                orientation="right"
                tickLine={false}
                axisLine={false}
                width={40}
                tick={CHART_AXIS_TICK}
              />
              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
              <Line
                isAnimationActive={false}
                yAxisId="wifi"
                type="monotone"
                dataKey="wifi"
                name="Wi-Fi (dBm)"
                stroke={CHART_COLORS.accepted}
                strokeWidth={2.5}
                dot={false}
                connectNulls={false}
              />
              <Line
                isAnimationActive={false}
                yAxisId="gsm"
                type="monotone"
                dataKey="gsm"
                name="GSM index"
                stroke={CHART_COLORS.liquid}
                strokeWidth={2.5}
                dot={false}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}

export function SensorErrorsCard({
  groups,
  total,
}: {
  groups: SensorErrorGroup[]
  total: number
}) {
  return (
    <Card
      title="Sensor errors"
      description={`${formatInteger(total)} sensor alerts in this range, grouped by sensor`}
      padded={false}
      className="h-full"
    >
      {groups.length === 0 ? (
        <EmptyState title="No sensor errors" description="No sensor_error alert was raised in this range." />
      ) : (
        <div className="overflow-x-auto">
          <MiniTable
            columns={[
              { label: 'Sensor' },
              { label: 'Count', align: 'right' },
              { label: 'Latest' },
              { label: 'Code' },
            ]}
            rows={groups.map((group) => [
              group.sensor,
              formatInteger(group.count),
              formatDateTime(group.latestAt),
              group.latestCode ?? '—',
            ])}
          />
        </div>
      )}
    </Card>
  )
}

export function IngestIssuesCard({
  issues,
  total,
}: {
  issues: IngestIssue[]
  total: number
}) {
  const visible = issues.slice(0, 20)

  return (
    <Card
      title="Ingest rejections & repairs"
      description={`${formatInteger(total)} issues written to ingest_errors`}
      padded={false}
      className="h-full"
      footer={
        total > visible.length ? (
          <p className="text-[11.5px] text-subtle">
            Showing the latest {visible.length} of {formatInteger(total)} issues.
          </p>
        ) : undefined
      }
    >
      {issues.length === 0 ? (
        <EmptyState title="No ingest issues" description="Every event passed validation in this range." />
      ) : (
        <div className="overflow-x-auto">
          <MiniTable
            columns={[
              { label: 'Time' },
              { label: 'Event UID' },
              { label: 'Error' },
            ]}
            rows={visible.map((issue) => [
              formatDateTime(issue.receivedAt),
              issue.eventUid ?? '—',
              <span key={issue.id} className="block max-w-[280px] whitespace-normal text-left">
                {issue.error}
              </span>,
            ])}
          />
        </div>
      )}
    </Card>
  )
}

export function SmsReliabilityCard({
  sms,
  alertCount,
}: {
  sms: SmsStats
  alertCount: number
}) {
  const total = sms.applicable
  const width = (value: number) => (total === 0 ? 0 : (value / total) * 100)

  return (
    <Card
      title="SMS reliability"
      description={`Delivery outcomes for ${formatInteger(alertCount)} alerts in this range`}
    >
      {total === 0 ? (
        <EmptyState
          title="No SMS attempts"
          description="Offline alerts are marked N/A and are excluded from SMS reliability."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-subtle">Sent</p>
              <p className="text-kpi-compact tabular text-ok">{formatInteger(sms.sent)}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-subtle">Failed</p>
              <p className="text-kpi-compact tabular text-danger">{formatInteger(sms.failed)}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-subtle">Pending</p>
              <p className="text-kpi-compact tabular text-info">{formatInteger(sms.pending)}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-subtle">Success rate</p>
              <p className="text-kpi-compact tabular text-strong">{formatPercent(sms.sentRate, 1)}</p>
            </div>
          </div>

          <div
            role="img"
            aria-label={`${sms.sent} sent, ${sms.failed} failed, ${sms.pending} pending`}
            className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-neutral-bg"
          >
            <span className="bg-ok" style={{ width: `${width(sms.sent)}%` }} />
            <span className="bg-danger" style={{ width: `${width(sms.failed)}%` }} />
            <span className="bg-blue-400" style={{ width: `${width(sms.pending)}%` }} />
          </div>

          <p className="mt-2 text-[11.5px] text-subtle">
            {formatInteger(sms.notApplicable)} not applicable (offline alerts are excluded). Success rate
            is sent ÷ (sent + failed); pending is not yet counted.
          </p>
        </>
      )}
    </Card>
  )
}
