import { ChevronDown, CircleAlert } from 'lucide-react'
import { clsx } from 'clsx'
import { useId, type ReactNode, type SelectHTMLAttributes } from 'react'

export interface SelectOption {
  value: string
  label: string
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label: string
  options: readonly SelectOption[]
  hint?: ReactNode
  error?: string | null
  containerClassName?: string
  insetChevron?: boolean
}

export function Select({
  label,
  options,
  hint,
  error,
  className,
  containerClassName,
  id,
  insetChevron = false,
  ...props
}: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const describedBy = [hint ? `${selectId}-hint` : null, error ? `${selectId}-error` : null]
    .filter(Boolean)
    .join(' ')

  const select = (
    <select
      id={selectId}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy || undefined}
      className={clsx(
        'h-11 w-full rounded-btn border bg-surface px-3 text-sm text-ink focus-ring',
        insetChevron && 'appearance-none pr-9',
        error ? 'border-danger' : 'border-border-strong',
        className,
      )}
      {...props}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )

  return (
    <div className={clsx('flex flex-col gap-1.5', containerClassName)}>
      <label htmlFor={selectId} className="text-[13px] font-semibold text-ink">
        {label}
      </label>
      {insetChevron ? (
        <div className="relative">
          {select}
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
        </div>
      ) : (
        select
      )}
      {hint && !error && (
        <p id={`${selectId}-hint`} className="text-caption text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${selectId}-error`} className="flex items-center gap-1.5 text-caption text-danger">
          <CircleAlert aria-hidden="true" className="h-3.5 w-3.5" />
          {error}
        </p>
      )}
    </div>
  )
}
