import type { CsvColumn, CsvValue } from '@/lib/csv'
import { formatLocalForExport, toIsoUtc } from '@/lib/time'

import { ALERT_CSV_COLUMNS } from './alertQueries'
import { buildAnalytics } from './analyticsQueries'
import { TRANSACTION_CSV_COLUMNS } from './transactionQueries'
import type { MockDb, Phase } from './types'

export type ExportRow = Record<string, CsvValue>

export interface ExportColumn {
  header: string
  key: string
}

export interface DatasetPayload {
  columns: ExportColumn[]
  rows: ExportRow[]
}

export interface ExportFilters {
  fromMs: number
  toMs: number
  phase: Phase | 'all'
}

export interface DatasetDefinition {
  id: string
  title: string
  description: string
  supportsPhase: boolean
  build: (db: MockDb, deviceId: string, filters: ExportFilters) => DatasetPayload
}

function fromColumns<T>(rows: T[], columns: readonly CsvColumn<T>[]): DatasetPayload {
  return {
    columns: columns.map((column) => ({ header: column.header, key: column.header })),
    rows: rows.map((row) => {
      const record: ExportRow = {}
      for (const column of columns) record[column.header] = column.value(row)
      return record
    }),
  }
}

function timestamp(value: string | null | undefined): string {
  return value ? toIsoUtc(value) : ''
}

function simpleColumns(columns: string[]): ExportColumn[] {
  return columns.map((header) => ({ header, key: header }))
}

export const EXPORT_DATASETS: readonly DatasetDefinition[] = [
  {
    id: 'transactions',
    title: 'Transactions',
    description: 'One row per bottle submission attempt, including ground-truth labels.',
    supportsPhase: true,
    build: (db, deviceId, filters) => {
      const rows = db.transactions
        .filter((txn) => {
          if (txn.deviceId !== deviceId) return false
          const at = Date.parse(txn.startedAt)
          if (Number.isNaN(at) || at < filters.fromMs || at > filters.toMs) return false
          return filters.phase === 'all' || txn.phase === filters.phase
        })
        .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
      return fromColumns(rows, TRANSACTION_CSV_COLUMNS)
    },
  },
  {
    id: 'alerts',
    title: 'Alerts',
    description: 'Alert log with SMS outcome, acknowledgment and resolution details.',
    supportsPhase: false,
    build: (db, deviceId, filters) => {
      const rows = db.alerts
        .filter((alert) => {
          if (alert.deviceId !== deviceId) return false
          const at = Date.parse(alert.occurredAt)
          return !Number.isNaN(at) && at >= filters.fromMs && at <= filters.toMs
        })
        .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
      return fromColumns(rows, ALERT_CSV_COLUMNS)
    },
  },
  {
    id: 'level_readings',
    title: 'Level readings',
    description: 'Bin and jug level samples, including the clamped-data flag.',
    supportsPhase: false,
    build: (db, deviceId, filters) => {
      const rows = db.levelReadings
        .filter((reading) => {
          if (reading.deviceId !== deviceId) return false
          const at = Date.parse(reading.occurredAt)
          return Number.isNaN(at) === false && at >= filters.fromMs && at <= filters.toMs
        })
        .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))

      const columns = simpleColumns([
        'Occurred at (UTC)',
        'Occurred at (Asia/Manila)',
        'Bin level (%)',
        'Jug level (%)',
        'Bin bottle count',
        'Bin weight (g)',
        'Jug weight (g)',
        'Was clamped',
      ])

      return {
        columns,
        rows: rows.map((reading) => ({
          'Occurred at (UTC)': timestamp(reading.occurredAt),
          'Occurred at (Asia/Manila)': formatLocalForExport(reading.occurredAt),
          'Bin level (%)': reading.binLevelPct,
          'Jug level (%)': reading.jugLevelPct,
          'Bin bottle count': reading.binBottleCount,
          'Bin weight (g)': reading.binWeightG,
          'Jug weight (g)': reading.jugWeightG,
          'Was clamped': reading.wasClamped,
        })),
      }
    },
  },
  {
    id: 'heartbeats',
    title: 'Heartbeats',
    description: 'Connectivity, uptime, queue depth and reported network latency.',
    supportsPhase: false,
    build: (db, deviceId, filters) => {
      const rows = db.heartbeats
        .filter((heartbeat) => {
          if (heartbeat.deviceId !== deviceId) return false
          const at = Date.parse(heartbeat.occurredAt)
          return !Number.isNaN(at) && at >= filters.fromMs && at <= filters.toMs
        })
        .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))

      const columns = simpleColumns([
        'Occurred at (UTC)',
        'Occurred at (Asia/Manila)',
        'Received at (UTC)',
        'Received at (Asia/Manila)',
        'Uptime (s)',
        'Wi-Fi RSSI (dBm)',
        'GSM RSSI',
        'Queue depth',
        'Network latency (ms)',
      ])

      return {
        columns,
        rows: rows.map((heartbeat) => ({
          'Occurred at (UTC)': timestamp(heartbeat.occurredAt),
          'Occurred at (Asia/Manila)': formatLocalForExport(heartbeat.occurredAt),
          'Received at (UTC)': timestamp(heartbeat.receivedAt),
          'Received at (Asia/Manila)': formatLocalForExport(heartbeat.receivedAt),
          'Uptime (s)': heartbeat.uptimeS,
          'Wi-Fi RSSI (dBm)': heartbeat.wifiRssiDbm,
          'GSM RSSI': heartbeat.gsmRssi,
          'Queue depth': heartbeat.queueDepth,
          'Network latency (ms)': heartbeat.networkLatencyMs,
        })),
      }
    },
  },
  {
    id: 'maintenance_events',
    title: 'Maintenance events',
    description: 'Bin-emptied and jug-replaced events with level before and after.',
    supportsPhase: false,
    build: (db, deviceId, filters) => {
      const rows = db.maintenanceEvents
        .filter((event) => {
          if (event.deviceId !== deviceId) return false
          const at = Date.parse(event.occurredAt)
          return !Number.isNaN(at) && at >= filters.fromMs && at <= filters.toMs
        })
        .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))

      const columns = simpleColumns([
        'Occurred at (UTC)',
        'Occurred at (Asia/Manila)',
        'Kind',
        'Level before (%)',
        'Level after (%)',
        'Bottle count before',
        'Note',
      ])

      return {
        columns,
        rows: rows.map((event) => ({
          'Occurred at (UTC)': timestamp(event.occurredAt),
          'Occurred at (Asia/Manila)': formatLocalForExport(event.occurredAt),
          Kind: event.kind,
          'Level before (%)': event.levelBeforePct,
          'Level after (%)': event.levelAfterPct,
          'Bottle count before': event.bottleCountBefore,
          Note: event.note,
        })),
      }
    },
  },
  {
    id: 'daily_summary',
    title: 'Daily summary',
    description: 'Per-day transaction counts, rejection reasons, water and temperature mix.',
    supportsPhase: true,
    build: (db, deviceId, filters) => {
      const analytics = buildAnalytics(db, deviceId, {
        fromMs: filters.fromMs,
        toMs: filters.toMs,
        phase: filters.phase,
      })

      const columns = simpleColumns([
        'Day (Asia/Manila)',
        'Transactions',
        'Accepted',
        'Rejected',
        'Non-PET',
        'Liquid inside',
        'Other',
        'Dispensed (mL)',
        'Room',
        'Cold',
      ])

      return {
        columns,
        rows: analytics.daily.map((point) => ({
          'Day (Asia/Manila)': point.day,
          Transactions: point.txCount,
          Accepted: point.accepted,
          Rejected: point.rejected,
          'Non-PET': point.rejNonPet,
          'Liquid inside': point.rejLiquid,
          Other: point.rejOther,
          'Dispensed (mL)': point.dispensedMl,
          Room: point.room,
          Cold: point.cold,
        })),
      }
    },
  },
]

export function datasetById(id: string): DatasetDefinition | undefined {
  return EXPORT_DATASETS.find((dataset) => dataset.id === id)
}

export function toCsvColumns(payload: DatasetPayload): CsvColumn<ExportRow>[] {
  return payload.columns.map((column) => ({
    header: column.header,
    value: (row: ExportRow) => row[column.key],
  }))
}
