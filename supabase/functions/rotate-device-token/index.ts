import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const authorization = req.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) return json({ error: 'server misconfigured' }, 500)

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await admin.auth.getUser(
    authorization.slice('Bearer '.length),
  )
  if (userError || !userData.user) return json({ error: 'unauthorized' }, 401)

  const { data: profile } = await admin
    .from('profiles')
    .select('role, is_active')
    .eq('id', userData.user.id)
    .maybeSingle()

  if (!profile || profile.role !== 'admin' || !profile.is_active) {
    return json({ error: 'forbidden' }, 403)
  }

  const body = (await req.json().catch(() => null)) as { device_id?: string } | null
  if (!body?.device_id) return json({ error: 'device_id is required' }, 400)

  const { data: device } = await admin
    .from('devices')
    .select('id, device_code')
    .eq('id', body.device_id)
    .maybeSingle()

  if (!device) return json({ error: 'device not found' }, 404)

  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const token = `bb_dev_${base64Url(bytes)}`
  const tokenHash = await sha256Hex(token)
  const rotatedAt = new Date().toISOString()

  const { error: credentialError } = await admin.from('device_credentials').upsert(
    {
      device_id: device.id,
      token_hash: tokenHash,
      rotated_at: rotatedAt,
    },
    { onConflict: 'device_id' },
  )

  if (credentialError) return json({ error: 'could not store device credential' }, 500)

  const { error: auditError } = await admin.from('audit_log').insert({
    actor: userData.user.id,
    action: 'token_rotate',
    target: device.id,
    meta: { rotated_at: rotatedAt, device_code: device.device_code },
  })

  if (auditError) return json({ error: 'token was rotated but the audit entry failed' }, 500)

  return json({
    token,
    rotated_at: rotatedAt,
    device_code: device.device_code,
  })
})
