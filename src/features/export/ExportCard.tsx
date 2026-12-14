import { Download, X } from 'lucide-react'
import { useRef, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { Select } from '@/components/ui/Select'
import { csvFilename, downloadCsv, toCsvFile } from '@/lib/csv'
import { recordExport } from '@/lib/mock/actions'
import { toCsvColumns, type DatasetDefinition, type ExportRow } from '@/lib/mock/exportQueries'
import { MOCK_DEVICE_ID } from '@/lib/mock/store'
import type { MockDb, Phase } from '@/lib/mock/types'
import { RANGE_OPTIONS, resolveRange, type RangePreset } from '@/lib/range'

const PHASE_OPTIONS = [
  { value: 'all', label: 'All phases' },
  { value: 'lab', label: 'Lab' },
  { value: 'pilot', label: 'Pilot' },
] as const

const CHUNK_SIZE = 1_000

function rangeFromState(preset: RangePreset, from: string, to: string) {
  const params = new URLSearchParams()
  params.set('range', preset)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  return resolveRange(params, Date.now(), RANGE_OPTIONS, '30d')
}

export function ExportCard({
  dataset,
  db,
  actor,
}: {
  dataset: DatasetDefinition
  db: MockDb
  actor: string
}) {
  const [preset, setPreset] = useState<RangePreset>('30d')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [phase, setPhase] = useState<Phase | 'all'>('all')
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const cancelRef = useRef(false)

  const run = async () => {
    if (running) return
    cancelRef.current = false
    setRunning(true)
    setProgress(0)
    setResult(null)
    setMessage(null)

    try {
      const range = rangeFromState(preset, from, to)
      const payload = dataset.build(db, MOCK_DEVICE_ID, {
        fromMs: range.fromMs,
        toMs: range.toMs,
        phase: dataset.supportsPhase ? phase : 'all',
      })

      const rows: ExportRow[] = []
      const total = payload.rows.length

      for (let index = 0; index < total; index += CHUNK_SIZE) {
        if (cancelRef.current) {
          setRunning(false)
          setProgress(0)
          setMessage('Export canceled. No file was downloaded.')
          return
        }
        rows.push(...payload.rows.slice(index, index + CHUNK_SIZE))
        setProgress(total === 0 ? 100 : Math.round((rows.length / total) * 100))
        await new Promise((resolve) => setTimeout(resolve, 30))
      }

      if (cancelRef.current) {
        setRunning(false)
        setProgress(0)
        setMessage('Export canceled. No file was downloaded.')
        return
      }

      downloadCsv(
        csvFilename(dataset.id, new Date(range.fromMs), new Date(range.toMs)),
        toCsvFile(rows, toCsvColumns(payload)),
      )
      recordExport(dataset.id, range.fromIso, range.toIso, rows.length, actor)
      setResult(`${rows.length} rows · ${range.label}`)
      setProgress(100)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The export failed.')
    } finally {
      setRunning(false)
    }
  }

  return (
    <Card title={dataset.title} description={dataset.description} fill className="h-full flex flex-col">
      <div className="flex flex-1 flex-col gap-3">
        <Select
          label="Range"
          value={preset}
          options={RANGE_OPTIONS}
          insetChevron
          onChange={(event) => setPreset(event.target.value as RangePreset)}
        />

        {preset === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="From"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => setFrom(event.target.value)}
            />
            <Input
              label="To"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
        )}

        <Select
          label="Phase"
          value={dataset.supportsPhase ? phase : 'all'}
          options={PHASE_OPTIONS}
          insetChevron
          disabled={!dataset.supportsPhase}
          onChange={(event) => setPhase(event.target.value as Phase | 'all')}
          hint={dataset.supportsPhase ? undefined : 'This dataset has no phase column.'}
        />

        {running ? (
          <>
            <ProgressBar value={progress} label={`${dataset.title} export progress`} />
            <Button
              variant="danger"
              size="sm"
              leadingIcon={<X className="h-3.5 w-3.5" />}
              onClick={() => {
                cancelRef.current = true
              }}
            >
              Cancel
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            className="mt-auto w-full"
            leadingIcon={<Download className="h-4 w-4" />}
            onClick={() => void run()}
          >
            Export CSV
          </Button>
        )}

        {result && <p className="text-[11.5px] text-ok">{result}</p>}
        {message && <p className="text-[11.5px] text-muted">{message}</p>}
      </div>
    </Card>
  )
}
