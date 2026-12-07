import { describe, expect, it } from 'vitest'

import {
  CRLF,
  UTF8_BOM,
  escapeCsvField,
  sanitizeCsvText,
  toCsv,
  toCsvFile,
  type CsvColumn,
} from '../csv'

interface Row {
  text: string
  amount: number
  flag: boolean
}

const columns: CsvColumn<Row>[] = [
  { header: 'Text', value: (row) => row.text },
  { header: 'Amount', value: (row) => row.amount },
  { header: 'Flag', value: (row) => row.flag },
]

describe('CSV escaping', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(escapeCsvField('a,b')).toBe('"a,b"')
    expect(escapeCsvField('a"b')).toBe('"a""b"')
    expect(escapeCsvField('a\nb')).toBe('"a\nb"')
    expect(escapeCsvField('plain')).toBe('plain')
  })

  it('neutralises formula-looking text but leaves numbers numeric', () => {
    expect(sanitizeCsvText('=cmd')).toBe("'=cmd")
    expect(sanitizeCsvText('+42')).toBe("'+42")
    expect(sanitizeCsvText('-cmd')).toBe("'-cmd")
    expect(sanitizeCsvText('@user')).toBe("'@user")

    const csv = toCsv([{ text: '=cmd', amount: -12.5, flag: true }], columns)
    expect(csv).toContain("'=cmd")
    expect(csv).toContain('-12.5')
    expect(csv).toContain('true')
  })

  it('writes CRLF rows and a UTF-8 BOM', () => {
    const csv = toCsv([{ text: 'one', amount: 1, flag: true }], columns)
    expect(csv.split(CRLF)).toHaveLength(2)
    expect(csv.startsWith(UTF8_BOM)).toBe(false)

    const file = toCsvFile([{ text: 'one', amount: 1, flag: true }], columns)
    expect(file.startsWith(UTF8_BOM)).toBe(true)
    expect(file.endsWith(CRLF)).toBe(true)
  })

  it('never lets a field break the column count', () => {
    const csv = toCsv([{ text: 'Bin full, please empty (urgent)', amount: 1, flag: false }], columns)
    expect(csv).toContain('"Bin full, please empty (urgent)"')
  })
})
