import type { MockDb } from './types'

export function markOfflineDevices(db: MockDb, nowMs: number = Date.now()): number {
  let created = 0
  const offlineAfterMs = (db.settings.offline_after_s ?? 90) * 1000

  for (const device of db.devices) {
    if (!device.isActive || !device.lastSeenAt) continue

    const lastSeenMs = Date.parse(device.lastSeenAt)
    if (Number.isNaN(lastSeenMs)) continue
    if (nowMs - lastSeenMs < offlineAfterMs) continue

    const alreadyOpen = db.alerts.some(
      (alert) =>
        alert.deviceId === device.id && alert.type === 'device_offline' && !alert.resolvedAt,
    )
    if (alreadyOpen) continue

    const occurredMs = lastSeenMs + offlineAfterMs
    db.alerts.push({
      id: `alert-offline-${occurredMs}`,
      deviceId: device.id,
      alertUid: `srv-offline-${Math.floor(occurredMs / 1000)}`,
      type: 'device_offline',
      severity: 'critical',
      message: `No heartbeat since ${new Date(lastSeenMs).toLocaleString('en-PH', {
        timeZone: 'Asia/Manila',
      })} (Asia/Manila).`,
      details: {
        last_seen_at: device.lastSeenAt,
        offline_after_s: db.settings.offline_after_s,
      },
      occurredAt: new Date(occurredMs).toISOString(),
      smsStatus: 'not_applicable',
      smsSentAt: null,
      acknowledgedBy: null,
      acknowledgedAt: null,
      ackNote: null,
      resolvedAt: null,
      resolvedBy: null,
    })
    created += 1
  }

  return created
}
