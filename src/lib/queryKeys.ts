
export interface DateWindow {
  from: string | null
  to: string | null
}

export const queryKeys = {
  devices: ['devices'] as const,
  device: (deviceId: string) => ['devices', deviceId] as const,
  deviceState: (deviceId: string) => ['device-state', deviceId] as const,
  settings: ['app-settings'] as const,

  overview: (deviceId: string, phase: string) => ['overview', deviceId, phase] as const,
  kpis: (deviceId: string, phase: string) => ['overview', 'kpis', deviceId, phase] as const,
  todayActivity: (deviceId: string, phase: string) =>
    ['overview', 'today-activity', deviceId, phase] as const,

  transactions: (deviceId: string, filters: Record<string, unknown>) =>
    ['transactions', deviceId, filters] as const,
  transactionTimeline: (transactionId: string) =>
    ['transactions', 'timeline', transactionId] as const,

  alerts: (deviceId: string, filters: Record<string, unknown>) =>
    ['alerts', deviceId, filters] as const,
  alertCounters: (deviceId: string) => ['alerts', 'counters', deviceId] as const,

  analytics: (deviceId: string, window: DateWindow, phase: string) =>
    ['analytics', deviceId, window, phase] as const,
  dailySummary: (deviceId: string, window: DateWindow, phase: string) =>
    ['analytics', 'daily', deviceId, window, phase] as const,
  rejectionReasons: (deviceId: string, window: DateWindow, phase: string) =>
    ['analytics', 'rejections', deviceId, window, phase] as const,
  hourlyDistribution: (deviceId: string, window: DateWindow, phase: string) =>
    ['analytics', 'hourly', deviceId, window, phase] as const,
  latencySeries: (deviceId: string, window: DateWindow, phase: string) =>
    ['analytics', 'latency', deviceId, window, phase] as const,

  health: (deviceId: string, window: DateWindow) => ['health', deviceId, window] as const,
  uptime: (deviceId: string, window: DateWindow) => ['health', 'uptime', deviceId, window] as const,
  outages: (deviceId: string, window: DateWindow) => ['health', 'outages', deviceId, window] as const,
  heartbeats: (deviceId: string, window: DateWindow) =>
    ['health', 'heartbeats', deviceId, window] as const,
  ingestDelay: (deviceId: string, window: DateWindow) =>
    ['health', 'ingest-delay', deviceId, window] as const,
  ingestErrors: (deviceId: string, window: DateWindow) =>
    ['health', 'ingest-errors', deviceId, window] as const,

  maintenance: (deviceId: string, window: DateWindow, phase: string) =>
    ['maintenance', deviceId, window, phase] as const,

  labQueue: (deviceId: string) => ['lab', 'queue', deviceId] as const,
  labMetrics: (deviceId: string, window: DateWindow, phase: string) =>
    ['lab', 'metrics', deviceId, window, phase] as const,
  labAlertTrials: (deviceId: string) => ['lab', 'alert-trials', deviceId] as const,
} as const
