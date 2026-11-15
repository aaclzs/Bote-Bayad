import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { Card } from '@/components/ui/Card'

const HOUR_TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 23]

function hourLabel(hour: number): string {
  if (hour === 0) return '12 AM'
  if (hour === 12) return '12 PM'
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`
}

export function ActivityChart({
  data,
  currentHour,
}: {
  data: Array<{ hour: number; count: number }>
  currentHour: number
}) {
  return (
    <Card
      title="Today's activity"
      description="Bottle transactions per hour, Asia/Manila"
      className="h-full"
    >
      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -18 }} barCategoryGap={6}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
            <XAxis
              dataKey="hour"
              ticks={HOUR_TICKS}
              tickFormatter={hourLabel}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--text-subtle)', fontSize: 11.5 }}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={44}
              tick={{ fill: 'var(--text-subtle)', fontSize: 11.5 }}
            />
            <Tooltip
              cursor={{ fill: 'rgba(62,133,238,0.08)' }}
              contentStyle={{
                borderRadius: 12,
                border: '1px solid var(--border)',
                boxShadow: 'var(--shadow-pop)',
                fontSize: 13,
                color: 'var(--text)',
              }}
              labelFormatter={(hour) => hourLabel(Number(hour))}
              formatter={(value) => [`${Number(value)} transactions`, '']}
            />
            <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={26}>
              {data.map((entry) => (
                <Cell
                  key={entry.hour}
                  fill={entry.hour === currentHour ? 'var(--blue-600)' : 'var(--blue-300)'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
