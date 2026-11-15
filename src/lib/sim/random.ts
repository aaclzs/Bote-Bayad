
export interface Rng {
  next(): number
  int(min: number, max: number): number
  float(min: number, max: number, decimals?: number): number
  chance(probability: number): boolean
  pick<T>(items: readonly T[]): T
  weighted<T>(items: ReadonlyArray<{ value: T; weight: number }>): T
  shuffle<T>(items: readonly T[]): T[]
  hex(length: number): string
}

export function seedFrom(input: string | number): number {
  if (typeof input === 'number') return input >>> 0
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

export function createRng(seed: string | number): Rng {
  let state = seedFrom(seed) || 0x9e3779b9
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  return {
    next,
    int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    float: (min, max, decimals = 2) => {
      const value = next() * (max - min) + min
      const factor = 10 ** decimals
      return Math.round(value * factor) / factor
    },
    chance: (probability) => next() < probability,
    pick: (items) => items[Math.floor(next() * items.length)],
    weighted: (items) => {
      const total = items.reduce((sum, item) => sum + item.weight, 0)
      let roll = next() * total
      for (const item of items) {
        roll -= item.weight
        if (roll <= 0) return item.value
      }
      return items[items.length - 1].value
    },
    shuffle: (items) => {
      const copy = [...items]
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1))
        ;[copy[i], copy[j]] = [copy[j], copy[i]]
      }
      return copy
    },
    hex: (length) =>
      Array.from({ length }, () => Math.floor(next() * 256).toString(16).padStart(2, '0')).join(''),
  }
}
