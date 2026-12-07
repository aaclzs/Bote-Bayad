import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface ModalProps {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  portal?: boolean
  compact?: boolean
  dense?: boolean
  showClose?: boolean
}

export function Modal({
  title,
  description,
  onClose,
  children,
  footer,
  portal = false,
  compact = false,
  dense = false,
  showClose = true,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const previouslyFocused = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  const titleId = useId()

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    previouslyFocused.current = document.activeElement as HTMLElement | null
    const firstField = panelRef.current?.querySelector<HTMLElement>(
      'input, select, textarea, button:not([data-close])',
    )
    firstField?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      }
      if (event.key !== 'Tab' || !panelRef.current) return

      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    const { overflow } = document.body.style
    const rootOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    if (portal) document.documentElement.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = overflow
      if (portal) document.documentElement.style.overflow = rootOverflow
      previouslyFocused.current?.focus()
    }
  }, [])

  const content = (
    <div
      className={
        compact
          ? 'fixed inset-0 z-[100] flex items-center justify-center p-3'
          : 'fixed inset-0 z-50 flex items-center justify-center p-6'
      }
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className={
          compact
            ? 'absolute inset-0 bg-[rgba(13,22,38,0.55)] backdrop-blur-[2px]'
            : 'absolute inset-0 bg-[rgba(13,22,38,0.28)] backdrop-blur-[2px]'
        }
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={
          compact
            ? 'relative max-h-[calc(100vh-1.5rem)] w-full max-w-sm overflow-y-auto rounded-[20px] border border-border bg-surface p-4 shadow-pop'
            : dense
              ? 'relative max-h-[calc(100vh-3rem)] w-full max-w-md overflow-y-auto rounded-[20px] border border-border bg-surface p-3 shadow-pop'
              : 'relative max-h-[calc(100vh-3rem)] w-full max-w-md overflow-y-auto rounded-[20px] border border-border bg-surface p-6 shadow-pop'
        }
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id={titleId}
              className={compact ? 'text-[16px] font-semibold leading-6 text-strong' : 'text-section-title text-strong'}
            >
              {title}
            </h2>
            {description && <p className="mt-1 text-caption text-muted">{description}</p>}
          </div>
          {showClose && (
            <button
              type="button"
              data-close
              onClick={onClose}
              aria-label="Close dialog"
              className={`flex shrink-0 items-center justify-center rounded-btn text-muted transition-colors hover:bg-surface-soft hover:text-ink focus-ring ${
                dense ? 'h-7 w-7' : 'h-9 w-9'
              }`}
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className={compact ? 'mt-3' : dense ? 'mt-2.5' : 'mt-4'}>{children}</div>
        {footer && (
          <div className={`${compact || dense ? 'mt-3' : 'mt-6'} flex justify-end gap-2`}>
            {footer}
          </div>
        )}
      </div>
    </div>
  )

  return portal ? createPortal(content, document.body) : content
}
