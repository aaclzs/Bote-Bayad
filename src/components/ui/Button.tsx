import { clsx } from 'clsx'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'md' | 'sm'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  leadingIcon?: ReactNode
}

const base =
  'inline-flex items-center justify-center gap-2 rounded-btn font-sans font-semibold transition-all duration-150 ease-smooth focus-ring disabled:cursor-not-allowed disabled:opacity-45'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-white shadow-card hover:brightness-105 active:scale-[0.98]',
  secondary:
    'border border-border-strong bg-surface text-ink hover:bg-blue-50 active:scale-[0.98]',
  ghost: 'bg-transparent text-blue-600 hover:bg-blue-50 active:scale-[0.98]',
  danger:
    'border border-danger-border bg-danger-bg text-danger hover:brightness-[0.98] active:scale-[0.98]',
}

const sizes: Record<ButtonSize, string> = {
  md: 'h-11 min-w-[44px] px-5 text-sm',
  sm: 'h-9 min-w-[36px] px-3.5 text-[13px]',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leadingIcon,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(base, variants[variant], sizes[size], className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : (
        leadingIcon
      )}
      {children}
    </button>
  )
}
