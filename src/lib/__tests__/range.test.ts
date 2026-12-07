import { describe, expect, it } from 'vitest'

import {
  readEnum,
  readPage,
  readPageSize,
  resolveRange,
  withParams,
  type RangePreset,
} from '../range'
import { formatRelativeLong, startOfLocalDay, startOfLocalWeek } from '../time'

const NOW = Date.UTC(2026, 10, 29, 12, 0, 0)

function params(values: Record<string, string>): URLSearchParams {
  return new URLSearchParams(values)
}

describe('Asia/Manila windows', () => {
  it('computes the local day and Monday week start', () => {
    expect(startOfLocalDay(new Date(NOW)).toISOString()).toBe('2026-11-28T16:00:00.000Z')
    expect(startOfLocalWeek(new Date(NOW)).toISOString()).toBe('2026-11-22T16:00:00.000Z')
  })

  it('resolves today, 7 days and 30 days from 00:00 Asia/Manila', () => {
    const today = resolveRange(params({ range: 'today' }), NOW)
    expect(today.fromIso).toBe('2026-11-28T16:00:00.000Z')
    expect(today.toMs).toBe(NOW)

    const week = resolveRange(params({ range: '7d' }), NOW)
    expect(week.fromIso).toBe('2026-11-22T16:00:00.000Z')

    const month = resolveRange(params({ range: '30d' }), NOW)
    expect(month.fromIso).toBe('2026-10-30T16:00:00.000Z')
  })

  it('resolves a rolling 24-hour window', () => {
    const range = resolveRange(params({ range: '24h' }), NOW, [
      { value: '24h', label: '24 hours' },
      { value: '7d', label: '7 days' },
      { value: 'custom', label: 'Custom' },
    ])
    expect(range.fromMs).toBe(NOW - 86_400_000)
  })

  it('makes custom end dates inclusive', () => {
    const range = resolveRange(params({ range: 'custom', from: '2026-11-01', to: '2026-11-03' }), NOW)
    expect(range.fromIso).toBe('2026-10-31T16:00:00.000Z')
    expect(range.toIso).toBe('2026-11-03T15:59:59.999Z')
    expect(range.fromDate).toBe('2026-11-01')
    expect(range.toDate).toBe('2026-11-03')
  })

  it('falls back to seven days when custom dates are missing', () => {
    const range = resolveRange(params({ range: 'custom' }), NOW)
    expect(range.preset).toBe('custom')
    expect(range.fromIso).toBe('2026-11-22T16:00:00.000Z')
  })

  it('formats long relative times for account activity', () => {
    const now = new Date('2026-11-29T12:00:00.000Z')
    expect(formatRelativeLong(new Date('2026-11-29T10:00:00.000Z'), now)).toBe('2 hours ago')
    expect(formatRelativeLong(new Date('2026-09-29T12:00:00.000Z'), now)).toBe('2 months ago')
    expect(formatRelativeLong(new Date('2025-11-29T12:00:00.000Z'), now)).toBe('1 year ago')
  })
})

describe('query parameter helpers', () => {
  it('reads enums, page and page size safely', () => {
    const query = params({ result: 'rejected', page: '4', pageSize: '100' })
    expect(readEnum(query, 'result', ['all', 'accepted', 'rejected'] as const, 'all')).toBe('rejected')
    expect(readEnum(query, 'unknown', ['a', 'b'] as const, 'a')).toBe('a')
    expect(readPage(query)).toBe(4)
    expect(readPageSize(query)).toBe(100)
    expect(readPage(params({ page: '0' }))).toBe(1)
    expect(readPageSize(params({ pageSize: '17' }))).toBe(25)
  })

  it('updates and removes parameters without losing others', () => {
    const next = withParams(params({ range: '7d', page: '2' }), { page: null, result: 'accepted' })
    expect(next.get('range')).toBe('7d')
    expect(next.get('page')).toBeNull()
    expect(next.get('result')).toBe('accepted')
  })
})

describe('range preset type', () => {
  it('accepts the supported presets', () => {
    const presets: RangePreset[] = ['today', '7d', '30d', '24h', 'custom']
    expect(presets).toHaveLength(5)
  })
})
