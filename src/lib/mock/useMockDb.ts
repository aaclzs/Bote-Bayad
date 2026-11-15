import { useSyncExternalStore } from 'react'

import { mockDb } from './store'
import type { MockDb } from './types'

export function useMockDb(): MockDb {
  return useSyncExternalStore(mockDb.subscribe, mockDb.get, mockDb.get)
}

export function useMockDbSelector<T>(selector: (db: MockDb) => T): T {
  const db = useMockDb()
  return selector(db)
}
