import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { ChartCard } from '@/components/ui/ChartCard'
import { MiniTable } from '@/components/ui/MiniTable'
import { Segmented } from '@/components/ui/Segmented'
import { CHART_AXIS_TICK, CHART_COLORS, CHART_GRID_STROKE, CHART_TOOLTIP_STYLE } from '@/lib/chart'
import { formatInteger, formatNumber, formatPercent } from '@/lib/format'
import type {
  ConfidencePoint,
  HistogramPoint,
  HourPoint,
  LatencyBucket,
  RejectionPoint,
  TemperatureStats,
  TrendPoint,
  WaterPoint,
} from '@/lib/mock/analyticsQueries'

function LegendList({
  items,
}: {
  items: ReadonlyArray<{ color: string; label: string; value: string; share: string }>
}) {
  return (
    <ul className="flex min-w-[180px] flex-col gap-2">
      {items.map((item) => (
        <li key={item.label} className="flex items-center justify-between gap-3 text-[12.5px]">
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: item.color }} />
            <span className="truncate text-ink">{item.label}</span>
          </span>
          <span className="shrink-0 text-right tabular text-muted">
            <span className="font-semibold text-ink">{item.value}</span>
            <span className="ml-2">{item.share}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function Donut({
  data,
  colors,
  centerLabel,
  centerValue,
}: {
  data: ReadonlyArray<{ label: string; value: number }>
  colors: readonly string[]
  centerLabel: string
  centerValue: string
}) {
  return (
    <div className="relative h-[210px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            isAnimationActive={false}
            data={[...data]}
            dataKey="value"
            nameKey="label"
            innerRadius={58}
            outerRadius={84}
            paddingAngle={2}
            stroke="var(--surface)"
            strokeWidth={2}
          >
            {data.map((entry, index) => (
              <Cell key={entry.label} fill={colors[index % colors.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[11px] font-medium uppercase tracking-wide text-subtle">{centerLabel}</span>
        <span className="text-kpi-compact tabular text-strong">{centerValue}</span>
      </div>
    </div>
  )
}

export function TrendChartCard({
  daily,
  hourly,
  empty,
}: {
  daily: TrendPoint[]
  hourly: TrendPoint[]
  empty: boolean
}) {
  const [granularity, setGranularity] = useState<'daily' | 'hourly'>('daily')
  const data = granularity === 'daily' ? daily : hourly

  return (
    <ChartCard
      title="Accepted vs rejected"
      description="Bottle transactions per bucket, Asia/Manila"
      empty={empty}
      emptyTitle="No data for this range"
      emptyDescription="Run the simulator or widen the date range."
      action={
        <Segmented<'daily' | 'hourly'>
          value={granularity}
          onChange={setGranularity}
          size="sm"
          ariaLabel="Granularity"
          options={[
            { value: 'daily', label: 'Daily' },
            { value: 'hourly', label: 'Hourly' },
          ]}
        />
      }
      table={
        <MiniTable
          columns={[
            { label: 'Bucket' },
            { label: 'Accepted', align: 'right' },
            { label: 'Rejected', align: 'right' },
            { label: 'Total', align: 'right' },
          ]}
          rows={data.map((point) => [
            point.label,
            formatInteger(point.accepted),
            formatInteger(point.rejected),
            formatInteger(point.total),
          ])}
        />
      }
    >
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -18 }} barCategoryGap={4}>
            <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} strokeDasharray="4 4" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              minTickGap={26}
              tick={CHART_AXIS_TICK}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={44}
              tick={CHART_AXIS_TICK}
            />
            <Tooltip cursor={{ fill: 'rgba(62,133,238,0.08)' }} contentStyle={CHART_TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
            <Bar isAnimationActive={false} dataKey="accepted" name="Accepted" stackId="result" fill={CHART_COLORS.accepted} radius={[4, 4, 0, 0]} maxBarSize={26} />
            <Bar isAnimationActive={false} dataKey="rejected" name="Rejected" stackId="result" fill={CHART_COLORS.rejected} radius={[4, 4, 0, 0]} maxBarSize={26} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}

export function RejectionChartCard({
  points,
  empty,
}: {
  points: RejectionPoint[]
  empty: boolean
}) {
  const total = points.reduce((sum, point) => sum + point.count, 0)
  const colors = [CHART_COLORS.nonPet, CHART_COLORS.liquid, CHART_COLORS.other]

  return (
    <ChartCard
      title="Rejection reasons"
      description="Share of rejected transactions"
      empty={empty}
      emptyTitle="No rejections in this range"
      emptyDescription="Accepted bottles are counted in the other charts."
      table={
        <MiniTable
          columns={[
            { label: 'Reason' },
            { label: 'Count', align: 'right' },
            { label: 'Share', align: 'right' },
          ]}
          rows={points.map((point) => [
            point.label,
            formatInteger(point.count),
            formatPercent(point.share, 1),
          ])}
        />
      }
    >
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-[210px] flex-1">
          <Donut
            data={points.map((point) => ({ label: point.label, value: point.count }))}
            colors={colors}
            centerLabel="Rejected"
            centerValue={formatInteger(total)}
          />
        </div>
        <LegendList
          items={points.map((point, index) => ({
            color: colors[index],
            label: point.label,
            value: formatInteger(point.count),
            share: formatPercent(point.share, 1),
          }))}
        />
      </div>
    </ChartCard>
  )
}

export function TemperatureChartCard({
  temperature,
  empty,
}: {
  temperature: TemperatureStats
  empty: boolean
}) {
  const colors = [CHART_COLORS.room, CHART_COLORS.cold]

  return (
    <ChartCard
      title="Room vs cold"
      description="Temperature selected by the depositor"
      empty={empty}
      emptyTitle="No temperature selections"
      emptyDescription="Accepted transactions choose room or cold water."
      table={
        <MiniTable
          columns={[
            { label: 'Selection' },
            { label: 'Count', align: 'right' },
            { label: 'Share', align: 'right' },
          ]}
          rows={[
            ['Room', formatInteger(temperature.room), formatPercent(temperature.roomShare, 1)],
            ['Cold', formatInteger(temperature.cold), formatPercent(temperature.coldShare, 1)],
          ]}
        />
      }
    >
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-[210px] flex-1">
          <Donut
            data={[
              { label: 'Room', value: temperature.room },
              { label: 'Cold', value: temperature.cold },
            ]}
            colors={colors}
            centerLabel="Selections"
            centerValue={formatInteger(temperature.total)}
          />
        </div>
        <LegendList
          items={[
            {
              color: colors[0],
              label: 'Room',
              value: formatInteger(temperature.room),
              share: formatPercent(temperature.roomShare, 1),
            },
            {
              color: colors[1],
              label: 'Cold',
              value: formatInteger(temperature.cold),
              share: formatPercent(temperature.coldShare, 1),
            },
          ]}
        />
      </div>
    </ChartCard>
  )
}

export function PeakHoursChartCard({
  hourly,
  empty,
}: {
  hourly: HourPoint[]
  empty: boolean
}) {
  return (
    <ChartCard
      title="Peak usage hours"
      description="Transactions per hour of day, Asia/Manila. The three busiest hours are highlighted."
      empty={empty}
      emptyTitle="No activity in this range"
      table={
        <MiniTable
          columns={[
            { label: 'Hour' },
            { label: 'Transactions', align: 'right' },
            { label: 'Top 3', align: 'right' },
          ]}
          rows={hourly.map((point) => [point.label, formatInteger(point.count), point.top ? 'Yes' : '—'])}
        />
      }
    >
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={hourly} margin={{ top: 8, right: 4, bottom: 0, left: -18 }} barCategoryGap={4}>
            <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} strokeDasharray="4 4" />
            <XAxis
              dataKey="label"
              ticks={hourly
                .filter((point) => [0, 3, 6, 9, 12, 15, 18, 21, 23].includes(point.hour))
                .map((point) => point.label)}
              tickLine={false}
              axisLine={false}
              tick={CHART_AXIS_TICK}
            />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} tick={CHART_AXIS_TICK} />
            <Tooltip cursor={{ fill: 'rgba(62,133,238,0.08)' }} contentStyle={CHART_TOOLTIP_STYLE} />
            <Bar isAnimationActive={false} dataKey="count" name="Transactions" maxBarSize={24}>
              {hourly.map((point) => (
                <Cell key={point.hour} fill={point.top ? 'var(--blue-600)' : 'var(--blue-200)'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}

export function WaterChartCard({
  water,
  empty,
}: {
  water: WaterPoint[]
  empty: boolean
}) {
  return (
    <ChartCard
      title="Water dispensed"
      description="Daily millilitres and the cumulative total"
      empty={empty}
      emptyTitle="No water dispensed"
      emptyDescription="Only completed transactions contribute to this chart."
      table={
        <MiniTable
          columns={[
            { label: 'Day' },
            { label: 'Dispensed (mL)', align: 'right' },
            { label: 'Cumulative (mL)', align: 'right' },
          ]}
          rows={water.map((point) => [
            point.label,
            formatNumber(point.dispensedMl, 1),
            formatNumber(point.cumulativeMl, 1),
          ])}
        />
      }
    >
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={water} margin={{ top: 8, right: 8, bottom: 0, left: -14 }} barCategoryGap={6}>
            <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} strokeDasharray="4 4" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              minTickGap={24}
              tick={CHART_AXIS_TICK}
            />
            <YAxis
              yAxisId="daily"
              tickLine={false}
              axisLine={false}
              width={54}
              tick={CHART_AXIS_TICK}
              tickFormatter={(value) => formatNumber(Number(value), 0)}
            />
            <YAxis
              yAxisId="cumulative"
              orientation="right"
              tickLine={false}
              axisLine={false}
              width={60}
              tick={CHART_AXIS_TICK}
              tickFormatter={(value) => formatNumber(Number(value), 0)}
            />
            <Tooltip contentStyle={CHART_TOOLTIP_STYLE} cursor={{ fill: 'rgba(62,133,238,0.08)' }} />
            <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
            <Bar
              isAnimationActive={false}
              yAxisId="daily"
              dataKey="dispensedMl"
              name="Daily (mL)"
              fill={CHART_COLORS.accepted}
              radius={[6, 6, 0, 0]}
              maxBarSize={24}
            />
            <Line
              isAnimationActive={false}
              yAxisId="cumulative"
              type="monotone"
              dataKey="cumulativeMl"
              name="Cumulative (mL)"
              stroke={CHART_COLORS.liquid}
              strokeWidth={2.5}
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}

export function LatencyTrendChartCard({
  series,
  empty,
}: {
  series: LatencyBucket[]
  empty: boolean
}) {
  const rows = series.filter((bucket) => bucket.n > 0)

  return (
    <ChartCard
      title="Validation latency over time"
      description="p50 and p95 of validation_latency_ms per bucket"
      empty={empty}
      emptyTitle="No latency measurements"
      table={
        <MiniTable
          columns={[
            { label: 'Bucket' },
            { label: 'p50 (ms)', align: 'right' },
            { label: 'p95 (ms)', align: 'right' },
            { label: 'n', align: 'right' },
          ]}
          rows={rows.map((bucket) => [
            bucket.label,
            formatNumber(bucket.p50, 0),
            formatNumber(bucket.p95, 0),
            formatInteger(bucket.n),
          ])}
        />
      }
    >
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -14 }}>
            <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} strokeDasharray="4 4" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              minTickGap={24}
              tick={CHART_AXIS_TICK}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={54}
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
    </ChartCard>
  )
}

export function LatencyHistogramCard({
  histogram,
  empty,
}: {
  histogram: HistogramPoint[]
  empty: boolean
}) {
  return (
    <ChartCard
      title="Latency distribution"
      description="Validation latency histogram for the selected range"
      empty={empty}
      emptyTitle="No latency measurements"
      table={
        <MiniTable
          columns={[
            { label: 'Bucket' },
            { label: 'Count', align: 'right' },
          ]}
          rows={histogram.map((point) => [point.label, formatInteger(point.count)])}
        />
      }
    >
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={histogram} margin={{ top: 8, right: 4, bottom: 0, left: -18 }} barCategoryGap={4}>
            <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} strokeDasharray="4 4" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval={0}
              tick={{ ...CHART_AXIS_TICK, fontSize: 10.5 }}
            />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} tick={CHART_AXIS_TICK} />
            <Tooltip cursor={{ fill: 'rgba(62,133,238,0.08)' }} contentStyle={CHART_TOOLTIP_STYLE} />
            <Bar isAnimationActive={false} dataKey="count" name="Transactions" fill={CHART_COLORS.accepted} radius={[6, 6, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}

export function ConfidenceChartCard({
  confidence,
  empty,
}: {
  confidence: ConfidencePoint[]
  empty: boolean
}) {
  return (
    <ChartCard
      title="Detection confidence"
      description="Confidence distribution split by validation result"
      empty={empty}
      emptyTitle="No confidence values"
      table={
        <MiniTable
          columns={[
            { label: 'Confidence' },
            { label: 'Accepted', align: 'right' },
            { label: 'Rejected', align: 'right' },
            { label: 'Total', align: 'right' },
          ]}
          rows={confidence.map((point) => [
            point.label,
            formatInteger(point.accepted),
            formatInteger(point.rejected),
            formatInteger(point.total),
          ])}
        />
      }
    >
      <div className="h-[250px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={confidence} margin={{ top: 8, right: 4, bottom: 0, left: -18 }} barCategoryGap={4}>
            <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} strokeDasharray="4 4" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval={0}
              tick={{ ...CHART_AXIS_TICK, fontSize: 10.5 }}
            />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} tick={CHART_AXIS_TICK} />
            <Tooltip cursor={{ fill: 'rgba(62,133,238,0.08)' }} contentStyle={CHART_TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
            <Bar isAnimationActive={false} dataKey="accepted" name="Accepted" stackId="confidence" fill={CHART_COLORS.accepted} maxBarSize={28} />
            <Bar isAnimationActive={false} dataKey="rejected" name="Rejected" stackId="confidence" fill={CHART_COLORS.rejected} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}
