export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export const MAX_AVATAR_BYTES = 512 * 1024
export const CROP_VIEWPORT_SIZE = 320
export const AVATAR_OUTPUT_SIZE = 512
export const MIN_CROP_ZOOM = 1
export const MAX_CROP_ZOOM = 4

export interface ImageSize {
  width: number
  height: number
}

export interface CropOffset {
  x: number
  y: number
}

export interface CropTransform {
  zoom: number
  offset: CropOffset
}

export interface CropSourceRect {
  sx: number
  sy: number
  size: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function isAvatarType(type: string): type is (typeof AVATAR_TYPES)[number] {
  return (AVATAR_TYPES as readonly string[]).includes(type)
}

export function coverScale(image: ImageSize, viewport: number): number {
  if (image.width <= 0 || image.height <= 0 || viewport <= 0) return 0
  return Math.max(viewport / image.width, viewport / image.height)
}

export function renderedImageSize(
  image: ImageSize,
  viewport: number,
  zoom: number,
): ImageSize {
  const scale = coverScale(image, viewport) * Math.max(MIN_CROP_ZOOM, zoom)
  return {
    width: image.width * scale,
    height: image.height * scale,
  }
}

export function clampCropOffset(
  offset: CropOffset,
  rendered: ImageSize,
  viewport: number,
): CropOffset {
  const x =
    rendered.width <= viewport
      ? (viewport - rendered.width) / 2
      : clamp(offset.x, viewport - rendered.width, 0)
  const y =
    rendered.height <= viewport
      ? (viewport - rendered.height) / 2
      : clamp(offset.y, viewport - rendered.height, 0)

  return { x, y }
}

export function createCropTransform(
  image: ImageSize,
  viewport = CROP_VIEWPORT_SIZE,
): CropTransform {
  const rendered = renderedImageSize(image, viewport, MIN_CROP_ZOOM)
  return {
    zoom: MIN_CROP_ZOOM,
    offset: {
      x: (viewport - rendered.width) / 2,
      y: (viewport - rendered.height) / 2,
    },
  }
}

export function applyCropZoom(
  transform: CropTransform,
  image: ImageSize,
  zoom: number,
  viewport = CROP_VIEWPORT_SIZE,
): CropTransform {
  const nextZoom = clamp(zoom, MIN_CROP_ZOOM, MAX_CROP_ZOOM)
  const currentRendered = renderedImageSize(image, viewport, transform.zoom)
  const nextRendered = renderedImageSize(image, viewport, nextZoom)

  if (currentRendered.width <= 0 || currentRendered.height <= 0) {
    return createCropTransform(image, viewport)
  }

  const centerX = (viewport / 2 - transform.offset.x) / currentRendered.width
  const centerY = (viewport / 2 - transform.offset.y) / currentRendered.height

  return {
    zoom: nextZoom,
    offset: clampCropOffset(
      {
        x: viewport / 2 - centerX * nextRendered.width,
        y: viewport / 2 - centerY * nextRendered.height,
      },
      nextRendered,
      viewport,
    ),
  }
}

export function moveCrop(
  transform: CropTransform,
  image: ImageSize,
  deltaX: number,
  deltaY: number,
  viewport = CROP_VIEWPORT_SIZE,
): CropTransform {
  const rendered = renderedImageSize(image, viewport, transform.zoom)
  return {
    zoom: transform.zoom,
    offset: clampCropOffset(
      {
        x: transform.offset.x + deltaX,
        y: transform.offset.y + deltaY,
      },
      rendered,
      viewport,
    ),
  }
}

export function getCropSourceRect(
  transform: CropTransform,
  image: ImageSize,
  viewport = CROP_VIEWPORT_SIZE,
): CropSourceRect {
  const rendered = renderedImageSize(image, viewport, transform.zoom)
  if (rendered.width <= 0 || rendered.height <= 0) return { sx: 0, sy: 0, size: 0 }

  const centerX = ((viewport / 2 - transform.offset.x) / rendered.width) * image.width
  const centerY = ((viewport / 2 - transform.offset.y) / rendered.height) * image.height
  const sourceWidth = (viewport / rendered.width) * image.width
  const sourceHeight = (viewport / rendered.height) * image.height
  const size = Math.min(sourceWidth, sourceHeight, image.width, image.height)

  return {
    sx: clamp(centerX - size / 2, 0, image.width - size),
    sy: clamp(centerY - size / 2, 0, image.height - size),
    size,
  }
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  if (comma === -1) return 0
  const payload = dataUrl.length - comma - 1
  const padding = dataUrl.endsWith('==') ? 2 : dataUrl.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((payload * 3) / 4) - padding)
}
