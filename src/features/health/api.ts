import { useMemo } from 'react'

import { buildHealth } from '@/lib/mock/healthQueries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import { useMockDb } from '@/lib/mock/useMockDb'

export function useHealth(fromMs: number, toMs: number, gapS: number, heartbeatS: number) {
  const db = useMockDb()
  return useMemo(
    () => buildHealth(db, MOCK_DEVICE_ID, fromMs, toMs, gapS, heartbeatS),
    [db, fromMs, toMs, gapS, heartbeatS],
  )
}
