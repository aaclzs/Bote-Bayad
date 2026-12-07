import { useMemo } from 'react'

import { alertCounters, selectAlerts, type AlertFilters } from '@/lib/mock/alertQueries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import { useMockDb } from '@/lib/mock/useMockDb'

export function useAlertRows(filters: AlertFilters) {
  const db = useMockDb()
  return useMemo(
    () => selectAlerts(db, MOCK_DEVICE_ID, filters),
    [db, filters.fromMs, filters.toMs, filters.tab, filters.type, filters.status, filters.smsStatus],
  )
}

export function useAlertCounters(fromMs: number, toMs: number) {
  const db = useMockDb()
  return useMemo(
    () => alertCounters(db, MOCK_DEVICE_ID, fromMs, toMs),
    [db, fromMs, toMs],
  )
}
