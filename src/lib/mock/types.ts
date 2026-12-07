
export type Phase = 'lab' | 'pilot'
export type MachineState =
  | 'idle'
  | 'validating'
  | 'awaiting_choice'
  | 'dispensing'
  | 'locked_low_jug'
  | 'error'

export type EventType =
  | 'boot'
  | 'heartbeat'
  | 'level_reading'
  | 'bottle_validation'
  | 'credit_cancelled'
  | 'temperature_selected'
  | 'dispense_completed'
  | 'dispense_error'
  | 'alert'
  | 'sms_result'
  | 'maintenance'
  | 'sensor_error'

export type ValidationResult = 'accepted' | 'rejected'
export type RejectReason = 'non_pet' | 'liquid_inside' | 'other'
export type FinalStatus =
  | 'in_progress'
  | 'rejected'
  | 'completed'
  | 'cancelled_user'
  | 'cancelled_timeout'
  | 'cancelled_other'
  | 'dispense_error'

export type AlertType = 'jug_low' | 'jug_empty' | 'bin_full' | 'device_offline' | 'sensor_error'
export type Severity = 'info' | 'warning' | 'critical'
export type SmsStatus = 'pending' | 'sent' | 'failed' | 'not_applicable'
export type Temperature = 'room' | 'cold'
export type ExpectedOutcome = 'accept' | 'reject_non_pet' | 'reject_liquid' | 'reject_other'

export interface ReportedConfig {
  credit_ml: number
  idle_choose_s: number
  idle_prompt_s: number
  container_wait_s: number
  jug_low_pct: number
  bin_full_pct: number
}

export interface Device {
  id: string
  deviceCode: string
  name: string
  location: string | null
  phase: Phase
  firmwareVersion: string | null
  lastSeenAt: string | null
  isActive: boolean
  createdAt: string
}

export interface DeviceState {
  deviceId: string
  machineState: MachineState | null
  lockoutActive: boolean
  binLevelPct: number | null
  jugLevelPct: number | null
  binStatus: 'ok' | 'full' | 'unknown'
  jugStatus: 'ok' | 'low' | 'empty' | 'unknown'
  binBottleCount: number | null
  binWeightG: number | null
  jugWeightG: number | null
  wifiRssiDbm: number | null
  gsmRssi: number | null
  queueDepth: number | null
  uptimeS: number | null
  reportedConfig: ReportedConfig | null
  levelsUpdatedAt: string | null
  updatedAt: string
}

export interface Transaction {
  id: string
  deviceId: string
  txnId: string
  phase: Phase
  startedAt: string
  validationResult: ValidationResult | null
  rejectReason: RejectReason | null
  detectionClass: string | null
  detectionConfidence: number | null
  weightG: number | null
  validationLatencyMs: number | null
  creditMl: number | null
  temperature: Temperature | null
  dispensedMl: number | null
  dispenseDurationMs: number | null
  finalStatus: FinalStatus
  completedAt: string | null
  expectedOutcome: ExpectedOutcome | null
  measuredMl: number | null
  labNote: string | null
  labelledBy: string | null
  labelledAt: string | null
}

export interface Alert {
  id: string
  deviceId: string
  alertUid: string
  type: AlertType
  severity: Severity
  message: string | null
  details: Record<string, unknown> | null
  occurredAt: string
  smsStatus: SmsStatus
  smsSentAt: string | null
  acknowledgedBy: string | null
  acknowledgedAt: string | null
  ackNote: string | null
  resolvedAt: string | null
  resolvedBy: 'maintenance_event' | 'heartbeat' | 'level_recovered' | 'manual' | null
}

export interface Heartbeat {
  deviceId: string
  occurredAt: string
  receivedAt: string
  uptimeS: number | null
  wifiRssiDbm: number | null
  gsmRssi: number | null
  queueDepth: number | null
  networkLatencyMs: number | null
}

export interface LevelReading {
  deviceId: string
  occurredAt: string
  binLevelPct: number | null
  jugLevelPct: number | null
  binBottleCount: number | null
  binWeightG: number | null
  jugWeightG: number | null
  wasClamped: boolean
}

export interface MaintenanceEvent {
  id: string
  deviceId: string
  eventUid: string
  kind: 'bin_emptied' | 'jug_replaced'
  occurredAt: string
  levelBeforePct: number | null
  levelAfterPct: number | null
  bottleCountBefore: number | null
  note: string | null
}

export interface RawEvent {
  id: number
  deviceId: string
  eventUid: string
  type: EventType
  txnId: string | null
  occurredAt: string
  receivedAt: string
  payload: Record<string, unknown>
}

export interface IngestError {
  id: number
  deviceId: string | null
  receivedAt: string
  eventUid: string | null
  error: string
  raw: Record<string, unknown> | null
}

export interface LabAlertTrial {
  id: string
  deviceId: string
  trialAt: string
  expectedAlert: AlertType
  alertReceived: boolean
  smsReceived: boolean | null
  note: string | null
  createdBy: string | null
}

export interface AuditEntry {
  id: number
  at: string
  actor: string | null
  action:
    | 'alert_ack'
    | 'txn_label'
    | 'token_rotate'
    | 'settings_update'
    | 'export'
    | 'device_update'
    | 'maintenance_note'
  target: string | null
  meta: Record<string, unknown> | null
}

export interface AppSettings {
  offline_after_s: number
  heartbeat_s: number
}

export interface DeviceCredentials {
  tokenHash: string
  rotatedAt: string | null
}

export interface MockDb {
  version: number
  devices: Device[]
  deviceStates: Record<string, DeviceState>
  deviceCredentials: DeviceCredentials | null
  transactions: Transaction[]
  alerts: Alert[]
  events: RawEvent[]
  heartbeats: Heartbeat[]
  levelReadings: LevelReading[]
  maintenanceEvents: MaintenanceEvent[]
  labAlertTrials: LabAlertTrial[]
  ingestErrors: IngestError[]
  auditLog: AuditEntry[]
  settings: AppSettings
}

export interface DeviceEvent {
  eventUid: string
  type: EventType
  occurredAt: string
  txnId?: string
  data?: DeviceEventData
}

export interface DeviceEventData {
  firmware_version?: string
  reset_reason?: string
  config?: ReportedConfig
  uptime_s?: number
  machine_state?: MachineState
  lockout_active?: boolean
  wifi_rssi_dbm?: number
  gsm_rssi?: number
  queue_depth?: number
  network_latency_ms?: number
  bin_level_pct?: number
  jug_level_pct?: number
  bin_status?: 'ok' | 'full' | 'unknown'
  jug_status?: 'ok' | 'low' | 'empty' | 'unknown'
  bin_bottle_count?: number
  bin_weight_g?: number
  jug_weight_g?: number
  result?: ValidationResult
  reject_reason?: RejectReason
  weight_g?: number
  detection_class?: string
  detection_confidence?: number
  validation_latency_ms?: number
  credit_ml?: number
  temperature?: Temperature
  target_ml?: number
  dispensed_ml?: number
  duration_ms?: number
  error_code?: string
  cause?: 'user' | 'idle_timeout' | 'container_timeout' | 'system'
  alert_type?: AlertType
  severity?: Severity
  message?: string
  sms_status?: SmsStatus
  sms_sent_at?: string
  details?: Record<string, unknown>
  sensor?: string
  code?: string
  alert_uid?: string
  kind?: 'bin_emptied' | 'jug_replaced'
  level_before_pct?: number
  level_after_pct?: number
  bottle_count_before?: number
}

export interface IngestResult {
  status: number
  accepted: string[]
  duplicates: string[]
  rejected: Array<{ eventUid: string | null; error: string }>
}

export interface IngestRequest {
  device_code: string
  sent_at?: string
  events: DeviceEvent[]
}
