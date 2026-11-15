
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'
import { z } from 'https://esm.sh/zod@3.23.8'

const MAX_EVENTS = 100
const MAX_BODY_BYTES = 256 * 1024
const FUTURE_TOLERANCE_MS = 5 * 60_000

const eventSchema = z.object({
  event_uid: z.string().min(1).max(128),
  type: z.enum([
    'boot',
    'heartbeat',
    'level_reading',
    'bottle_validation',
    'credit_cancelled',
    'temperature_selected',
    'dispense_completed',
    'dispense_error',
    'alert',
    'sms_result',
    'maintenance',
    'sensor_error',
  ]),
  occurred_at: z.string().datetime({ offset: true }),
  txn_id: z.string().min(1).max(128).optional(),
  data: z.record(z.unknown()).default({}),
})

const envelopeSchema = z.object({
  device_code: z.string().min(1).max(64),
  sent_at: z.string().datetime({ offset: true }).optional(),
  events: z.array(eventSchema).min(1).max(MAX_EVENTS),
})

type IngestResult = {
  accepted: string[]
  duplicates: string[]
  rejected: Array<{ event_uid: string | null; error: string }>
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') ?? ''
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  return match ? match[1].trim() : null
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method !== 'POST') {
    return json({ error: 'method not allowed' }, 405)
  }

  const length = Number(request.headers.get('content-length') ?? '0')
  if (length > MAX_BODY_BYTES) {
    return json({ error: 'payload too large' }, 413)
  }

  const token = bearerToken(request)
  if (!token || !token.startsWith('bb_dev_')) {
    return json({ error: 'unauthorized' }, 401)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) {
    console.error('ingest: missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
    return json({ error: 'server misconfigured' }, 500)
  }

  let envelope: z.infer<typeof envelopeSchema>
  try {
    const raw = await request.text()
    if (raw.length > MAX_BODY_BYTES) return json({ error: 'payload too large' }, 413)
    const parsed = envelopeSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      return json({ error: 'invalid envelope', issues: parsed.error.issues }, 422)
    }
    envelope = parsed.data
  } catch {
    return json({ error: 'body is not valid JSON' }, 422)
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: device, error: deviceError } = await supabase
    .from('devices')
    .select('id, device_code, is_active, phase')
    .eq('device_code', envelope.device_code)
    .maybeSingle()

  if (deviceError) {
    console.error('ingest: device lookup failed', deviceError.message)
    return json({ error: 'server error' }, 500)
  }
  if (!device || !device.is_active) {
    return json({ error: 'unauthorized' }, 401)
  }

  const { data: credentials, error: credentialError } = await supabase
    .from('device_credentials')
    .select('token_hash')
    .eq('device_id', device.id)
    .maybeSingle()

  if (credentialError) {
    console.error('ingest: credential lookup failed', credentialError.message)
    return json({ error: 'server error' }, 500)
  }

  const presentedHash = await sha256Hex(token)
  if (!credentials || !timingSafeEqual(credentials.token_hash, presentedHash)) {
    return json({ error: 'unauthorized' }, 401)
  }

  const now = Date.now()
  const events = envelope.events.map((event) => {
    const occurred = Date.parse(event.occurred_at)
    if (Number.isNaN(occurred)) return event
    if (occurred - now > FUTURE_TOLERANCE_MS) {
      return { ...event, occurred_at: new Date(now).toISOString() }
    }
    return event
  })

  const { data, error } = await supabase.rpc('ingest_events', {
    p_device: device.id,
    p_events: events,
  })

  if (error) {
    console.error('ingest: rpc failed', error.message)
    return json({ error: 'ingest failed' }, 500)
  }

  const result = (data ?? { accepted: [], duplicates: [], rejected: [] }) as IngestResult
  return json(result, 200)
})
