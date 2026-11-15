import { mockDb } from './store'

export function acknowledgeAlert(alertId: string, note: string | null = null): void {
  mockDb.mutate((draft) => {
    const alert = draft.alerts.find((row) => row.id === alertId)
    if (!alert || alert.acknowledgedAt) return

    alert.acknowledgedBy = 'mock-admin-0001'
    alert.acknowledgedAt = new Date().toISOString()
    alert.ackNote = note

    draft.auditLog.unshift({
      id: draft.auditLog.length + 1,
      at: alert.acknowledgedAt,
      actor: 'mock-admin-0001',
      action: 'alert_ack',
      target: alertId,
      meta: { note },
    })
  })
}
