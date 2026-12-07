import { clsx } from 'clsx'
import type { HTMLAttributes, ReactNode } from 'react'

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: ReactNode
  action?: ReactNode
  description?: ReactNode
  footer?: ReactNode
  solid?: boolean
  padded?: boolean
  fill?: boolean
  children?: ReactNode
}

export function Card({
  title,
  action,
  description,
  footer,
  solid = false,
  padded = true,
  fill = false,
  className,
  children,
  ...props
}: CardProps) {
  return (
    <section
      className={clsx(solid ? 'card-solid' : 'card', fill && 'flex flex-col', className)}
      {...props}
    >
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 px-5 pt-4">
          <div className="min-w-0">
            {title && <h2 className="text-section-title text-strong">{title}</h2>}
            {description && <p className="mt-0.5 text-caption text-muted">{description}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div
        className={clsx(
          padded ? 'p-5' : 'pt-3 pb-5',
          fill && 'flex flex-1 flex-col',
        )}
      >
        {children}
      </div>
      {footer && <footer className="border-t border-border px-5 py-2.5">{footer}</footer>}
    </section>
  )
}
