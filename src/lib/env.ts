import { z } from 'zod'


const supabaseSchema = z.object({
  url: z
    .string({ required_error: 'VITE_SUPABASE_URL is not set' })
    .trim()
    .min(1, 'VITE_SUPABASE_URL is empty')
    .url('VITE_SUPABASE_URL must be a valid URL (https://<project>.supabase.co)'),
  anonKey: z
    .string({ required_error: 'VITE_SUPABASE_ANON_KEY is not set' })
    .trim()
    .min(1, 'VITE_SUPABASE_ANON_KEY is empty'),
})

const timeoutSchema = z
  .coerce.number({ invalid_type_error: 'VITE_INACTIVITY_TIMEOUT_MIN must be a number' })
  .int()
  .positive()
  .max(24 * 60)

export interface SupabaseConfig {
  url: string
  anonKey: string
}

const parsedSupabase = supabaseSchema.safeParse({
  url: import.meta.env.VITE_SUPABASE_URL,
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
})

const parsedTimeout = timeoutSchema.safeParse(import.meta.env.VITE_INACTIVITY_TIMEOUT_MIN ?? 30)

export const supabaseConfig: SupabaseConfig | null = parsedSupabase.success
  ? parsedSupabase.data
  : null

export const supabaseConfigIssues: string[] = parsedSupabase.success
  ? []
  : parsedSupabase.error.issues.map((issue) => issue.message)

export const isSupabaseConfigured = supabaseConfig !== null

export type DataMode = 'mock' | 'supabase'

const requestedMode = (import.meta.env.VITE_DATA_MODE ?? '').trim().toLowerCase()
export const dataMode: DataMode =
  requestedMode === 'supabase'
    ? 'supabase'
    : requestedMode === 'mock'
      ? 'mock'
      : isSupabaseConfigured
        ? 'supabase'
        : 'mock'

export const isMockMode = dataMode === 'mock'

const mockAdminSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  fullName: z.string().trim().min(1),
})

const parsedMockAdmin = mockAdminSchema.safeParse({
  email: import.meta.env.VITE_MOCK_ADMIN_EMAIL ?? 'admin@gmail.com',
  password: import.meta.env.VITE_MOCK_ADMIN_PASSWORD ?? '1234',
  fullName: import.meta.env.VITE_MOCK_ADMIN_NAME ?? 'AC Sabangan',
})

export const mockAdmin = parsedMockAdmin.success
  ? parsedMockAdmin.data
  : { email: 'admin@gmail.com', password: '1234', fullName: 'AC Sabangan' }

export const env = {
  timezone: (import.meta.env.VITE_APP_TIMEZONE ?? 'Asia/Manila').trim() || 'Asia/Manila',
  inactivityTimeoutMin: parsedTimeout.success ? parsedTimeout.data : 30,
  isSupabaseConfigured,
  dataMode,
  isMockMode,
} as const

export const APP_NAME = 'Bote-Bayad Admin'
