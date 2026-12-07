import { mockDb, RETENTION, trimInPlace } from './store'
import type { AuditEntry } from './types'

interface AuditInput {
  at: string
  actor: string
  action: AuditEntry['action']
  target: string | null
  meta: Record<string, unknown> | null
}

function nextAuditId(entries: Array<{ id: number }>): number {
  return entries.reduce((max, entry) => Math.max(max, entry.id), 0) + 1
}

function appendAudit(draft: { auditLog: AuditEntry[] }, input: AuditInput): void {
  draft.auditLog.unshift({
    id: nextAuditId(draft.auditLog),
    at: input.at,
    actor: input.actor,
    action: input.action,
    target: input.target,
    meta: input.meta,
  })
  trimInPlace(draft.auditLog, RETENTION.auditLog)
}

export function acknowledgeAlert(
  alertId: string,
  note: string | null = null,
  actor: string = 'mock-admin-0001',
): boolean {
  let acknowledged = false

  mockDb.mutate((draft) => {
    const alert = draft.alerts.find((row) => row.id === alertId)
    if (!alert || alert.acknowledgedAt) return

    alert.acknowledgedBy = actor
    alert.acknowledgedAt = new Date().toISOString()
    alert.ackNote = note

    appendAudit(draft, {
      at: alert.acknowledgedAt,
      actor,
      action: 'alert_ack',
      target: alertId,
      meta: { note },
    })
    acknowledged = true
  })

  return acknowledged
}

export function recordExport(
  dataset: string,
  fromIso: string,
  toIso: string,
  rows: number,
  actor: string = 'mock-admin-0001',
): void {
  mockDb.mutate((draft) => {
    appendAudit(draft, {
      at: new Date().toISOString(),
      actor,
      action: 'export',
      target: dataset,
      meta: { from: fromIso, to: toIso, rows },
    })
  })
}

export function addMaintenanceNote(
  eventId: string,
  note: string,
  actor: string = 'mock-admin-0001',
): boolean {
  let saved = false
  mockDb.mutate((draft) => {
    const event = draft.maintenanceEvents.find((row) => row.id === eventId)
    if (!event) return
    event.note = note.trim() || null
    appendAudit(draft, {
      at: new Date().toISOString(),
      actor,
      action: 'maintenance_note',
      target: eventId,
      meta: { note: event.note },
    })
    saved = true
  })
  return saved
}
