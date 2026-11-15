#!/usr/bin/env node

import {
  buildBackfillBatches,
  buildChaosBatch,
  buildLabBatches,
  buildOutageQueue,
  createMachine,
  tick,
  type Machine,
} from '../../src/lib/sim/machine'
import type { DeviceEvent } from '../../src/lib/mock/types'

interface Options {
  mode: 'live' | 'backfill' | 'outage' | 'chaos' | 'lab'
  url: string
  token: string
  device: string
  days: number
  minutes: number
  count: number
  seed: number
  speed: number
}

const MAX_BATCH = 100
const MAX_BODY_BYTES = 256 * 1024

function fail(message: string): never {
  console.error(`error: ${message}`)
  process.exit(1)
}

function parseArgs(argv: string[]): Options {
  const [modeArg, ...rest] = argv
  const mode = (modeArg ?? 'live') as Options['mode']
  if (!['live', 'backfill', 'outage', 'chaos', 'lab'].includes(mode)) {
    fail(`unknown mode "${modeArg}". Use live | backfill | outage | chaos | lab.`)
  }

  const flags = new Map<string, string>()
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i]
    if (!arg.startsWith('--')) continue
    const key = arg.slice(2)
    const next = rest[i + 1]
    if (next && !next.startsWith('--')) {
      flags.set(key, next)
      i += 1
    } else {
      flags.set(key, 'true')
    }
  }

  const url = flags.get('url') ?? process.env.SUPABASE_URL ?? ''
  const token = flags.get('token') ?? process.env.DEVICE_TOKEN ?? ''
  if (!url) fail('missing --url (or SUPABASE_URL)')
  if (!token) fail('missing --token (or DEVICE_TOKEN)')

  return {
    mode,
    url: url.replace(/\/+$/, ''),
    token,
    device: flags.get('device') ?? process.env.DEVICE_CODE ?? 'BB-001',
    days: Number(flags.get('days') ?? 14),
    minutes: Number(flags.get('minutes') ?? 10),
    count: Number(flags.get('count') ?? 24),
    seed: Number(flags.get('seed') ?? process.env.SIM_SEED ?? 20261110),
    speed: Number(flags.get('speed') ?? 1),
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function chunk(events: DeviceEvent[]): DeviceEvent[][] {
  const sorted = [...events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
  const batches: DeviceEvent[][] = []
  let batch: DeviceEvent[] = []
  let bytes = 0

  for (const event of sorted) {
    const size = JSON.stringify(event).length
    if (batch.length > 0 && (batch.length >= MAX_BATCH || bytes + size > MAX_BODY_BYTES / 2)) {
      batches.push(batch)
      batch = []
      bytes = 0
    }
    batch.push(event)
    bytes += size
  }
  if (batch.length > 0) batches.push(batch)
  return batches
}

interface IngestResponse {
  accepted?: string[]
  duplicates?: string[]
  rejected?: Array<{ event_uid?: string | null; error?: string }>
}

const totals = { accepted: 0, duplicates: 0, rejected: 0, requests: 0, failed: 0 }

async function post(
  options: Options,
  events: DeviceEvent[],
  token: string = options.token,
  label = '',
): Promise<IngestResponse | null> {
  const body = JSON.stringify({
    device_code: options.device,
    sent_at: new Date().toISOString(),
    events,
  })

  const endpoint = `${options.url}/functions/v1/ingest`
  const attempts = 5

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body,
      })
    } catch (error) {
      if (attempt === attempts) {
        totals.failed += 1
        console.error(`  network error: ${(error as Error).message}`)
        return null
      }
      await sleep(500 * 2 ** attempt + Math.random() * 400)
      continue
    }

    if (response.status === 401) {
      console.error(`  ${label}401 — the device token was rejected`)
      totals.failed += 1
      return null
    }
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get('retry-after') ?? 1)
      console.warn(`  429 rate limited, retrying after ${retryAfter}s`)
      await sleep(retryAfter * 1000)
      continue
    }
    if (response.status === 422) {
      console.error(`  ${label}422 — envelope rejected: ${await response.text()}`)
      totals.failed += 1
      return null
    }
    if (response.status >= 500) {
      if (attempt === attempts) {
        totals.failed += 1
        console.error(`  ${label}${response.status} after ${attempts} attempts`)
        return null
      }
      await sleep(500 * 2 ** attempt + Math.random() * 400)
      continue
    }

    const data = (await response.json()) as IngestResponse
    totals.requests += 1
    totals.accepted += data.accepted?.length ?? 0
    totals.duplicates += data.duplicates?.length ?? 0
    totals.rejected += data.rejected?.length ?? 0

    console.log(
      `  ${label}${response.status} accepted=${data.accepted?.length ?? 0} duplicates=${
        data.duplicates?.length ?? 0
      } rejected=${data.rejected?.length ?? 0}`,
    )
    data.rejected?.slice(0, 3).forEach((item) => {
      console.log(`    rejected ${item.event_uid ?? '(no uid)'}: ${item.error ?? 'unknown error'}`)
    })
    return data
  }
  return null
}

async function sendAll(options: Options, events: DeviceEvent[], label?: string): Promise<void> {
  const batches = chunk(events)
  for (let index = 0; index < batches.length; index += 1) {
    await post(options, batches[index], options.token, `${label ?? ''}[${index + 1}/${batches.length}] `)
  }
}

function machineFor(options: Options, phase: 'lab' | 'pilot' = 'lab'): Machine {
  return createMachine({ deviceCode: options.device, phase, seed: options.seed })
}

function report(): void {
  console.log(
    `\ndone: ${totals.requests} requests, ${totals.accepted} accepted, ${totals.duplicates} duplicates, ` +
      `${totals.rejected} rejected${totals.failed ? `, ${totals.failed} failed requests` : ''}`,
  )
}

async function runLive(options: Options): Promise<void> {
  const machine = machineFor(options)
  console.log(`live: ${options.device} → ${options.url} (Ctrl+C to stop)`)

  let stopping = false
  process.on('SIGINT', () => {
    stopping = true
  })

  while (!stopping) {
    const events = tick(machine, Date.now())
    if (events.length > 0) await sendAll(options, events)
    await sleep(Math.max(1_000, 15_000 / options.speed))
  }
  report()
}

async function runBackfill(options: Options): Promise<void> {
  console.log(`backfill: ${options.days} days for ${options.device}`)
  const machine = machineFor(options)
  const batches = buildBackfillBatches(machine, options.days, Date.now())
  for (let index = 0; index < batches.length; index += 1) {
    await post(options, batches[index], options.token, `[${index + 1}/${batches.length}] `)
  }
  report()
}

async function runOutage(options: Options): Promise<void> {
  console.log(`outage: simulating ${options.minutes} minutes offline, then flushing`)
  const machine = machineFor(options)
  const queued = buildOutageQueue(machine, options.minutes, Date.now())
  console.log(`  queued ${queued.length} events locally`)
  await sleep(5_000)
  await sendAll(options, queued, 'flush ')
  report()
}

async function runChaos(options: Options): Promise<void> {
  console.log('chaos: bad token, duplicates, malformed and future-dated events')
  const machine = machineFor(options)

  console.log('1. wrong token (expect 401)')
  await post(options, tick(machine, Date.now()), 'bb_dev_deliberately_wrong_token', 'bad-token ')

  const base = tick(machine, Date.now())
  const chaos = buildChaosBatch(machine, base, Date.now())

  console.log('2. shuffled batch with duplicates and invalid events')
  await sendAll(options, chaos.events, 'chaos ')

  console.log('3. replay of the same events (expect duplicates)')
  await sendAll(options, chaos.events, 'replay ')

  report()
}

async function runLab(options: Options): Promise<void> {
  console.log(`lab: ${options.count} trials`)
  const machine = machineFor(options)
  const { batches, specs } = buildLabBatches(machine, options.count, Date.now())
  for (let index = 0; index < batches.length; index += 1) {
    await post(options, batches[index], options.token, `[${index + 1}/${batches.length}] `)
  }
  const accepted = specs.filter((spec) => spec.machineAccepted).length
  console.log(`  ${accepted}/${specs.length} accepted by the machine; label them in the dashboard`)
  report()
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2))
  console.log(`mode=${options.mode} device=${options.device} seed=${options.seed}`)

  switch (options.mode) {
    case 'live':
      await runLive(options)
      break
    case 'backfill':
      await runBackfill(options)
      break
    case 'outage':
      await runOutage(options)
      break
    case 'chaos':
      await runChaos(options)
      break
    case 'lab':
      await runLab(options)
      break
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
