import { Cpu, LockKeyhole, Radio, Signal, Timer, Wifi, WifiOff } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { formatDateTime, formatDuration, formatRelative } from '@/lib/time'
import type { Device, DeviceState, MachineState } from '@/lib/mock/types'

const STATE_LABEL: Record<MachineState, string> = {
  idle: 'Idle',
  validating: 'Validating',
  awaiting_choice: 'Awaiting choice',
  dispensing: 'Dispensing',
  locked_low_jug: 'Locked: low jug',
  error: 'Error',
}

function stateTone(state: MachineState | null): 'ok' | 'info' | 'warn' | 'danger' | 'neutral' {
  if (!state) return 'neutral'
  if (state === 'error') return 'danger'
  if (state === 'locked_low_jug') return 'warn'
  if (state === 'idle') return 'ok'
  return 'info'
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-subtle">{label}</p>
      <p className="truncate text-[13px] font-semibold tabular text-ink">{value}</p>
    </div>
  )
}

export function MachineStatusCard({
  device,
  state,
  online,
  now,
}: {
  device: Device
  state: DeviceState
  online: boolean
  now: number
}) {
  const lastSeen = device.lastSeenAt
  const signal = (value: number | null) => (value === null ? '—' : `${value} dBm`)

  return (
    <Card
      title="Machine status"
      action={
        <Link to="/health" className="text-caption font-semibold text-blue-600 hover:underline">
          System health
        </Link>
      }
      className="h-full"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {online ? (
          <Badge tone="ok" icon={<Wifi className="h-3.5 w-3.5" />}>
            Online
          </Badge>
        ) : (
          <Badge tone="danger" icon={<WifiOff className="h-3.5 w-3.5" />}>
            Offline
          </Badge>
        )}

        <Badge tone={stateTone(state.machineState)} icon={<Cpu className="h-3.5 w-3.5" />}>
          {state.machineState ? STATE_LABEL[state.machineState] : 'Unknown'}
        </Badge>

        {state.lockoutActive && (
          <Badge tone="warn" icon={<LockKeyhole className="h-3.5 w-3.5" />}>
            Lockout
          </Badge>
        )}
      </div>

      <p className="mt-2 text-[13px] text-muted">
        {lastSeen ? (
          <>
            Last seen{' '}
            <span className="font-medium tabular text-ink" title={formatDateTime(lastSeen)}>
              {now - Date.parse(lastSeen) < 60_000
                ? 'just now'
                : formatRelative(lastSeen, new Date(now))}
            </span>
            <span className="mt-0.5 block text-[11.5px] text-subtle">{formatDateTime(lastSeen)}</span>
          </>
        ) : (
          <span className="text-subtle">No data received yet</span>
        )}
      </p>

      <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2 border-t border-border pt-3">
        <Stat label="Firmware" value={device.firmwareVersion ?? '—'} />
        <Stat label="Uptime" value={formatDuration(state.uptimeS)} />
        <Stat label="Queue" value={state.queueDepth === null ? '—' : `${state.queueDepth}`} />
        <Stat label="Wi-Fi" value={signal(state.wifiRssiDbm)} />
        <Stat label="GSM" value={signal(state.gsmRssi)} />
        <Stat label="Phase" value={device.phase === 'pilot' ? 'Pilot' : 'Lab'} />
      </dl>

      <div className="mt-2 flex items-center gap-4 border-t border-border pt-2 text-[11.5px] text-subtle">
        <span className="flex items-center gap-1.5">
          <Signal aria-hidden="true" className="h-3.5 w-3.5" />
          {online ? 'Reporting' : 'Not reporting'}
        </span>
        <span className="flex items-center gap-1.5">
          <Radio aria-hidden="true" className="h-3.5 w-3.5" />
          {device.deviceCode}
        </span>
        <span className="flex items-center gap-1.5">
          <Timer aria-hidden="true" className="h-3.5 w-3.5" />
          {device.location ?? '—'}
        </span>
      </div>
    </Card>
  )
}
