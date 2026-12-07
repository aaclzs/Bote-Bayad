import { clsx } from 'clsx'

import { Input } from './Input'
import { Segmented } from './Segmented'
import type { RangeOption, RangePreset } from '@/lib/range'

export interface RangeFilterProps {
  preset: RangePreset
  from: string
  to: string
  options: readonly RangeOption[]
  onChange: (next: { preset: RangePreset; from?: string; to?: string }) => void
  label?: string
  className?: string
}

export function RangeFilter({
  preset,
  from,
  to,
  options,
  onChange,
  label = 'Date range',
  className,
}: RangeFilterProps) {
  return (
    <div className={clsx('flex flex-wrap items-end gap-3', className)}>
      <Segmented<RangePreset>
        label={label}
        value={preset}
        options={options}
        onChange={(value) => onChange({ preset: value })}
      />

      {preset === 'custom' && (
        <>
          <Input
            label="From"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => onChange({ preset, from: event.target.value, to })}
            className="w-[150px]"
          />
          <Input
            label="To"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => onChange({ preset, from, to: event.target.value })}
            className="w-[150px]"
          />
        </>
      )}
    </div>
  )
}
