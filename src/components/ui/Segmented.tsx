import { clsx } from 'clsx'
import type { ReactNode } from 'react'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

export interface SegmentedProps<T extends string> {
  value: T
  options: readonly SegmentedOption<T>[]
  onChange: (value: T) => void
  label?: string
  ariaLabel?: string
  size?: 'sm' | 'md'
  className?: string
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  ariaLabel,
  size = 'md',
  className,
}: SegmentedProps<T>) {
  const height = size === 'sm' ? 'h-8' : 'h-11'
  const text = size === 'sm' ? 'text-[12.5px]' : 'text-[13.5px]'

  const control = (
    <div
      role="group"
      aria-label={ariaLabel ?? label}
      className={clsx(
        'inline-flex items-center gap-0.5 rounded-btn bg-neutral-bg p-0.5',
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={clsx(
              'inline-flex items-center justify-center gap-1.5 rounded-[10px] px-3 font-semibold transition-all duration-150 focus-ring',
              height,
              text,
              selected
                ? 'bg-surface text-blue-600 shadow-sm'
                : 'text-muted hover:text-ink',
            )}
          >
            {option.icon}
            {option.label}
          </button>
        )
      })}
    </div>
  )

  if (!label) return control

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-ink">{label}</span>
      {control}
    </div>
  )
}
