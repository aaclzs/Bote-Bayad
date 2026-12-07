import { ZoomIn } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'

import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'

import {
  AVATAR_OUTPUT_SIZE,
  CROP_VIEWPORT_SIZE,
  MAX_AVATAR_BYTES,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  applyCropZoom,
  createCropTransform,
  estimateDataUrlBytes,
  getCropSourceRect,
  moveCrop,
  renderedImageSize,
  type CropTransform,
  type ImageSize,
} from './avatarCrop'
import type { AuthActionResult } from './AuthProvider'

function createAvatarDataUrl(
  image: HTMLImageElement,
  imageSize: ImageSize,
  transform: CropTransform,
): string {
  const source = getCropSourceRect(transform, imageSize)
  if (source.size <= 0) throw new Error('The photo could not be cropped.')

  for (const outputSize of [AVATAR_OUTPUT_SIZE, 384, 256]) {
    const canvas = document.createElement('canvas')
    canvas.width = outputSize
    canvas.height = outputSize
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Your browser could not prepare the photo.')

    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      image,
      source.sx,
      source.sy,
      source.size,
      source.size,
      0,
      0,
      outputSize,
      outputSize,
    )

    for (const quality of [0.92, 0.82, 0.72, 0.62]) {
      const dataUrl = canvas.toDataURL('image/webp', quality)
      if (estimateDataUrlBytes(dataUrl) <= MAX_AVATAR_BYTES) return dataUrl
    }
  }

  throw new Error('The cropped photo is too large to save. Try a smaller image.')
}

export function AvatarCropDialog({
  source,
  onCancel,
  onSave,
}: {
  source: string
  onCancel: () => void
  onSave: (dataUrl: string) => Promise<AuthActionResult>
}) {
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [imageSize, setImageSize] = useState<ImageSize | null>(null)
  const [transform, setTransform] = useState<CropTransform | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [dragging, setDragging] = useState(false)

  const viewportRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null)
  const zoomId = useId()

  useEffect(() => {
    let cancelled = false
    const next = new Image()
    next.onload = () => {
      if (cancelled) return
      const size = { width: next.naturalWidth, height: next.naturalHeight }
      if (size.width <= 0 || size.height <= 0) {
        setLoadError('That image could not be read.')
        return
      }
      setImage(next)
      setImageSize(size)
      setTransform(createCropTransform(size))
      setLoadError(null)
    }
    next.onerror = () => {
      if (!cancelled) setLoadError('That image could not be read. Try another file.')
    }
    next.src = source

    return () => {
      cancelled = true
    }
  }, [source])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !image || !imageSize || !transform) return

    const pixelRatio = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
    const pixels = Math.round(CROP_VIEWPORT_SIZE * pixelRatio)
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels
      canvas.height = pixels
    }

    const context = canvas.getContext('2d')
    if (!context) return

    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    context.clearRect(0, 0, CROP_VIEWPORT_SIZE, CROP_VIEWPORT_SIZE)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'

    const rendered = renderedImageSize(imageSize, CROP_VIEWPORT_SIZE, transform.zoom)
    context.drawImage(
      image,
      transform.offset.x,
      transform.offset.y,
      rendered.width,
      rendered.height,
    )
  }, [image, imageSize, transform])

  const pointerScale = () => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return 1
    return CROP_VIEWPORT_SIZE / rect.width
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!imageSize || !transform) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.currentTarget.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
    setDragging(true)
    setSaveError(null)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || !imageSize || drag.pointerId !== event.pointerId) return

    const scale = pointerScale()
    const deltaX = (event.clientX - drag.x) * scale
    const deltaY = (event.clientY - drag.y) * scale
    drag.x = event.clientX
    drag.y = event.clientY
    setTransform((previous) =>
      previous ? moveCrop(previous, imageSize, deltaX, deltaY) : previous,
    )
  }

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const onCropKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!imageSize) return
    const step = event.shiftKey ? 24 : 8
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const delta = moves[event.key]
    if (!delta) return
    event.preventDefault()
    setSaveError(null)
    setTransform((previous) =>
      previous ? moveCrop(previous, imageSize, delta[0], delta[1]) : previous,
    )
  }

  const onZoomChange = (value: string) => {
    if (!imageSize) return
    setSaveError(null)
    setTransform((previous) =>
      previous ? applyCropZoom(previous, imageSize, Number(value)) : previous,
    )
  }

  const onSavePhoto = async () => {
    if (!image || !imageSize || !transform || saving) return
    setSaving(true)
    setSaveError(null)

    try {
      const result = await onSave(createAvatarDataUrl(image, imageSize, transform))
      if (!result.ok) setSaveError(result.error)
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : 'The profile photo could not be saved.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Crop profile picture"
      onClose={onCancel}
      portal
      compact
      showClose={false}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={onSavePhoto} loading={saving} disabled={!image || Boolean(loadError)}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div
          ref={viewportRef}
          role="group"
          aria-label="Crop preview. Drag the photo or use the arrow keys to reposition it."
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={onCropKeyDown}
          style={{ width: 'min(300px, calc(100vh - 15rem))' }}
          className="relative mx-auto aspect-square max-w-[300px] touch-none select-none overflow-hidden rounded-[18px] bg-[#0d1626] focus-ring"
        >
          <canvas
            ref={canvasRef}
            className={`h-full w-full ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              boxShadow:
                '0 0 0 9999px rgba(13, 22, 38, 0.58), inset 0 0 0 1.5px rgba(255, 255, 255, 0.85)',
            }}
          />
          {!image && !loadError && (
            <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-6 text-center text-caption text-white/80">
              Loading photo…
            </p>
          )}
        </div>

        {loadError && (
          <p role="alert" className="text-caption font-medium text-danger">
            {loadError}
          </p>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={zoomId} className="flex items-center gap-2 text-[13px] font-semibold text-ink">
              <ZoomIn aria-hidden="true" className="h-4 w-4 text-muted" />
              Zoom
            </label>
            <span className="text-caption tabular text-muted">
              {Math.round((transform?.zoom ?? MIN_CROP_ZOOM) * 100)}%
            </span>
          </div>
          <input
            id={zoomId}
            type="range"
            min={MIN_CROP_ZOOM}
            max={MAX_CROP_ZOOM}
            step={0.01}
            value={transform?.zoom ?? MIN_CROP_ZOOM}
            onChange={(event) => onZoomChange(event.target.value)}
            disabled={!image || Boolean(loadError)}
            className="h-2 w-full cursor-pointer accent-blue-600 disabled:cursor-not-allowed disabled:opacity-45"
          />
        </div>

        {saveError && (
          <p role="alert" className="text-caption font-medium text-danger">
            {saveError}
          </p>
        )}
      </div>
    </Modal>
  )
}
