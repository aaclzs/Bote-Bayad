
export const UTF8_BOM = '\uFEFF'
export const CRLF = '\r\n'

export type CsvValue = string | number | boolean | null | undefined

export interface CsvColumn<Row> {
  header: string
  value: (row: Row) => CsvValue
}

const INJECTION_PREFIX = /^[=+\-@\t\r]/

export function sanitizeCsvText(value: string): string {
  return INJECTION_PREFIX.test(value) ? `'${value}` : value
}

function serialize(value: CsvValue): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return sanitizeCsvText(value)
}

export function escapeCsvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

export function toCsv<Row>(rows: readonly Row[], columns: readonly CsvColumn<Row>[]): string {
  const header = columns.map((column) => escapeCsvField(sanitizeCsvText(column.header))).join(',')
  const lines = rows.map((row) =>
    columns.map((column) => escapeCsvField(serialize(column.value(row)))).join(','),
  )
  return [header, ...lines].join(CRLF)
}

export function toCsvFile<Row>(rows: readonly Row[], columns: readonly CsvColumn<Row>[]): string {
  return `${UTF8_BOM}${toCsv(rows, columns)}${CRLF}`
}

function stamp(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`
}

function dayStamp(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
}

export function csvFilename(
  dataset: string,
  from: Date | string | null,
  to: Date | string | null,
  now: Date = new Date(),
): string {
  const fromPart = from ? dayStamp(new Date(from)) : 'all'
  const toPart = to ? dayStamp(new Date(to)) : 'all'
  return `bote-bayad_${dataset}_${fromPart}_${toPart}_${stamp(now)}.csv`
}

export function downloadCsv(filename: string, contents: string): void {
  if (typeof document === 'undefined') return
  const blob = new Blob([contents], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
