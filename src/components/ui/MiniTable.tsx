import type { ReactNode } from 'react'

export interface MiniTableColumn {
  label: string
  align?: 'left' | 'right'
}

export function MiniTable({
  columns,
  rows,
}: {
  columns: readonly MiniTableColumn[]
  rows: ReadonlyArray<ReadonlyArray<ReactNode>>
}) {
  return (
    <table className="w-full min-w-[360px] border-collapse text-[12.5px]">
      <thead>
        <tr className="bg-surface-soft text-table-head uppercase text-muted">
          {columns.map((column) => (
            <th
              key={column.label}
              className={`px-3 py-2 font-semibold ${column.align === 'right' ? 'text-right' : 'text-left'}`}
            >
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex} className="border-t border-border">
            {row.map((cell, cellIndex) => (
              <td
                key={cellIndex}
                className={`px-3 py-1.5 tabular text-ink ${columns[cellIndex]?.align === 'right' ? 'text-right' : 'text-left'}`}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
