import { ChartColumnBig, Table2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { Card } from './Card'
import { EmptyState } from './EmptyState'
import { Segmented } from './Segmented'

export interface ChartCardProps {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
  table?: ReactNode
  empty?: boolean
  emptyTitle?: string
  emptyDescription?: string
  footer?: ReactNode
  className?: string
}

type View = 'chart' | 'table'

export function ChartCard({
  title,
  description,
  action,
  children,
  table,
  empty = false,
  emptyTitle = 'No data for this range',
  emptyDescription,
  footer,
  className,
}: ChartCardProps) {
  const [view, setView] = useState<View>('chart')

  return (
    <Card
      title={title}
      description={description}
      className={className}
      footer={footer}
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {action}
          {table && (
            <Segmented<View>
              value={view}
              onChange={setView}
              size="sm"
              ariaLabel={`${title} view`}
              options={[
                { value: 'chart', label: 'Chart', icon: <ChartColumnBig className="h-3.5 w-3.5" /> },
                { value: 'table', label: 'Table', icon: <Table2 className="h-3.5 w-3.5" /> },
              ]}
            />
          )}
        </div>
      }
    >
      {empty ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : view === 'table' && table ? (
        <div className="overflow-x-auto">{table}</div>
      ) : (
        <div role="img" aria-label={`${title} chart`}>
          {children}
        </div>
      )}
    </Card>
  )
}
