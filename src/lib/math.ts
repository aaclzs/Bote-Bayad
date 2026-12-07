
export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

export function quantile(values: readonly number[], q: number): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  if (sorted.length === 1) return sorted[0]
  const position = (sorted.length - 1) * q
  const base = Math.floor(position)
  const rest = position - base
  const next = sorted[base + 1]
  if (next === undefined) return sorted[base]
  return sorted[base] + rest * (next - sorted[base])
}

export function maxOf(values: readonly number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((max, value) => (value > max ? value : max), values[0])
}

export function minOf(values: readonly number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((min, value) => (value < min ? value : min), values[0])
}

export function sampleStdDev(values: readonly number[]): number | null {
  if (values.length < 2) return null
  const average = mean(values)
  if (average === null) return null
  const variance =
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1)
  return Math.sqrt(variance)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function round(value: number, digits = 0): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export interface NumberBin {
  label: string
  min: number | null
  max: number | null
}

export function countBins(values: readonly number[], bins: readonly NumberBin[]): number[] {
  const counts = bins.map(() => 0)
  for (const value of values) {
    const index = bins.findIndex((bin) => {
      const above = bin.min === null || value >= bin.min
      const below = bin.max === null || value < bin.max
      return above && below
    })
    if (index >= 0) counts[index] += 1
  }
  return counts
}
