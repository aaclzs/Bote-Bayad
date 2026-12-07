import { useMemo } from 'react'

import { selectTransactions, type TransactionFilters } from '@/lib/mock/transactionQueries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import { useMockDb } from '@/lib/mock/useMockDb'

export function useTransactionRows(filters: TransactionFilters) {
  const db = useMockDb()
  return useMemo(
    () => selectTransactions(db, MOCK_DEVICE_ID, filters),
    [
      db,
      filters.fromMs,
      filters.toMs,
      filters.phase,
      filters.result,
      filters.rejectReason,
      filters.temperature,
      filters.finalStatus,
    ],
  )
}
