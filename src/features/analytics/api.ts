import { useMemo } from 'react'

import { buildAnalytics, type AnalyticsFilters } from '@/lib/mock/analyticsQueries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import { useMockDb } from '@/lib/mock/useMockDb'

export function useAnalytics(filters: AnalyticsFilters) {
  const db = useMockDb()
  return useMemo(
    () => buildAnalytics(db, MOCK_DEVICE_ID, filters),
    [db, filters.fromMs, filters.toMs, filters.phase],
  )
}
