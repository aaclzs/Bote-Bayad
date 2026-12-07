import { CircleAlert } from 'lucide-react'
import { clsx } from 'clsx'
import { useId, type ReactNode, type TextareaHTMLAttributes } from 'react'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  hint?: ReactNode
  error?: string | null
}

export function Textarea({ label, hint, error, className, id, ...props }: TextareaProps) {
  const generatedId = useId()
  const textareaId = id ?? generatedId
  const describedBy = [hint ? `${textareaId}-hint` : null, error ? `${textareaId}-error` : null]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={textareaId} className="text-[13px] font-semibold text-ink">
        {label}
      </label>
      <textarea
        id={textareaId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={clsx(
          'w-full resize-y rounded-btn border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-subtle focus-ring',
          error ? 'border-danger' : 'border-border-strong',
          className,
        )}
        {...props}
      />
      {hint && !error && (
        <p id={`${textareaId}-hint`} className="text-caption text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${textareaId}-error`} className="flex items-center gap-1.5 text-caption text-danger">
          <CircleAlert aria-hidden="true" className="h-3.5 w-3.5" />
          {error}
        </p>
      )}
    </div>
  )
}
