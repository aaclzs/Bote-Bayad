import { describe, expect, it } from 'vitest'

import {
  CROP_VIEWPORT_SIZE,
  applyCropZoom,
  clampCropOffset,
  createCropTransform,
  estimateDataUrlBytes,
  getCropSourceRect,
  moveCrop,
  renderedImageSize,
  type ImageSize,
} from '../avatarCrop'

const landscape: ImageSize = { width: 1600, height: 900 }
const portrait: ImageSize = { width: 900, height: 1600 }
const viewport = CROP_VIEWPORT_SIZE

function expectCovered(rendered: ImageSize) {
  expect(rendered.width).toBeGreaterThanOrEqual(viewport - 1e-9)
  expect(rendered.height).toBeGreaterThanOrEqual(viewport - 1e-9)
}

describe('avatar crop geometry', () => {
  it('covers the square viewport for any image ratio without empty edges', () => {
    for (const image of [landscape, portrait, { width: 1000, height: 1000 }]) {
      const transform = createCropTransform(image)
      const rendered = renderedImageSize(image, viewport, transform.zoom)

      expectCovered(rendered)
      expect(transform.offset.x).toBeLessThanOrEqual(0)
      expect(transform.offset.y).toBeLessThanOrEqual(0)
      expect(transform.offset.x + rendered.width).toBeGreaterThanOrEqual(viewport - 1e-9)
      expect(transform.offset.y + rendered.height).toBeGreaterThanOrEqual(viewport - 1e-9)
    }
  })

  it('keeps the image inside the viewport when dragged', () => {
    const transform = createCropTransform(landscape)
    const rendered = renderedImageSize(landscape, viewport, transform.zoom)

    const topLeft = moveCrop(transform, landscape, 10_000, 10_000)
    expect(topLeft.offset.x).toBe(0)
    expect(topLeft.offset.y).toBe(0)

    const bottomRight = moveCrop(transform, landscape, -10_000, -10_000)
    expect(bottomRight.offset.x).toBeCloseTo(viewport - rendered.width)
    expect(bottomRight.offset.y).toBeCloseTo(viewport - rendered.height)
    expect(clampCropOffset(bottomRight.offset, rendered, viewport)).toEqual(bottomRight.offset)
  })

  it('returns a square source rect that stays within the image', () => {
    for (const image of [landscape, portrait]) {
      for (const zoom of [1, 2.5]) {
        const base = createCropTransform(image)
        const zoomed = applyCropZoom(base, image, zoom)
        const moved = moveCrop(zoomed, image, 40, -25)
        const rect = getCropSourceRect(moved, image)

        expect(rect.size).toBeGreaterThan(0)
        expect(rect.sx).toBeGreaterThanOrEqual(0)
        expect(rect.sy).toBeGreaterThanOrEqual(0)
        expect(rect.sx + rect.size).toBeLessThanOrEqual(image.width + 1e-9)
        expect(rect.sy + rect.size).toBeLessThanOrEqual(image.height + 1e-9)
      }
    }
  })

  it('zooms around the centre of the crop area', () => {
    const start = createCropTransform(landscape)
    const zoomed = applyCropZoom(start, landscape, 2)
    const startRect = getCropSourceRect(start, landscape)
    const zoomedRect = getCropSourceRect(zoomed, landscape)

    expect(zoomedRect.size).toBeLessThan(startRect.size)
    expect(zoomedRect.sx + zoomedRect.size / 2).toBeCloseTo(
      startRect.sx + startRect.size / 2,
    )
    expect(zoomedRect.sy + zoomedRect.size / 2).toBeCloseTo(
      startRect.sy + startRect.size / 2,
    )
  })

  it('estimates data URL bytes', () => {
    expect(estimateDataUrlBytes('data:image/png;base64,AAAA')).toBe(3)
    expect(estimateDataUrlBytes('not-a-data-url')).toBe(0)
  })
})
