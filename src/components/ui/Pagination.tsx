import { ChevronLeft, ChevronRight } from 'lucide-react'
import { clsx } from 'clsx'

import { Button } from './Button'

export interface PaginationProps {
  page: number
  pageCount: number
  pageSize: number
  total: number
  onPage: (page: number) => void
  onPageSize: (pageSize: number) => void
}

const PAGE_SIZES = [25, 50, 100]

function pageWindow(page: number, pageCount: number): number[] {
  const start = Math.max(1, Math.min(page - 2, pageCount - 4))
  const end = Math.min(pageCount, start + 4)
  return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index)
}

export function Pagination({
  page,
  pageCount,
  pageSize,
  total,
  onPage,
  onPageSize,
}: PaginationProps) {
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1
  const last = Math.min(total, page * pageSize)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
      <p className="text-caption tabular text-muted">
        Showing <span className="font-semibold text-ink">{first}</span>–
        <span className="font-semibold text-ink">{last}</span> of{' '}
        <span className="font-semibold text-ink">{total}</span>
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-caption text-muted">
          Rows per page
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(event) => onPageSize(Number(event.target.value))}
            className="h-9 rounded-btn border border-border-strong bg-surface px-2 text-[13px] text-ink focus-ring"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1">
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
            className="px-2"
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </Button>

          {pageWindow(page, pageCount).map((value) => (
            <button
              key={value}
              type="button"
              aria-label={`Page ${value}`}
              aria-current={value === page ? 'page' : undefined}
              onClick={() => onPage(value)}
              className={clsx(
                'flex h-9 min-w-[36px] items-center justify-center rounded-btn text-[13px] font-semibold tabular transition-colors focus-ring',
                value === page
                  ? 'bg-primary text-white shadow-card'
                  : 'border border-border-strong bg-surface text-ink hover:bg-blue-50',
              )}
            >
              {value}
            </button>
          ))}

          <Button
            variant="secondary"
            size="sm"
            aria-label="Next page"
            disabled={page >= pageCount}
            onClick={() => onPage(page + 1)}
            className="px-2"
          >
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
