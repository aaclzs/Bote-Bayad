import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import type { MaintenanceEvent } from '@/lib/mock/types'
import { formatDateTime } from '@/lib/time'

export function MaintenanceNoteDialog({
  event,
  onClose,
  onSave,
}: {
  event: MaintenanceEvent
  onClose: () => void
  onSave: (note: string) => void
}) {
  const [note, setNote] = useState(event.note ?? '')

  return (
    <Modal
      title="Maintenance note"
      description={`${event.kind === 'bin_emptied' ? 'Bin emptied' : 'Jug replaced'} · ${formatDateTime(event.occurredAt)}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onSave(note)}>Save note</Button>
        </>
      }
    >
      <p className="text-caption text-muted">
        The event itself comes from the machine and is read-only. This note is the only editable
        field on the maintenance page.
      </p>
      <Textarea
        className="mt-4"
        label="Note"
        rows={3}
        value={note}
        onChange={(input) => setNote(input.target.value)}
        placeholder="Bin replaced during lab cleaning"
      />
    </Modal>
  )
}
