import { useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Textarea'
import type { Alert } from '@/lib/mock/types'
import { formatDateTime } from '@/lib/time'

import { ALERT_TYPE_LABEL } from './alertMeta'

export function AcknowledgeDialog({
  alert,
  onClose,
  onConfirm,
}: {
  alert: Alert
  onClose: () => void
  onConfirm: (note: string | null) => void
}) {
  const [note, setNote] = useState('')

  return (
    <Modal
      title="Acknowledge alert"
      description={`${ALERT_TYPE_LABEL[alert.type]} · ${formatDateTime(alert.occurredAt)}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onConfirm(note.trim() || null)}>Acknowledge</Button>
        </>
      }
    >
      <p className="text-caption text-muted">
        Acknowledging marks the alert as seen. It does not resolve it. Resolution happens automatically
        from a maintenance event, a heartbeat, or level recovery.
      </p>
      <Textarea
        className="mt-4"
        label="Note (optional)"
        rows={3}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="What did you check?"
      />
    </Modal>
  )
}
