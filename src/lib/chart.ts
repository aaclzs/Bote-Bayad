
export const CHART_COLORS = {
  accepted: 'var(--chart-accepted)',
  rejected: 'var(--chart-rejected)',
  nonPet: 'var(--chart-non-pet)',
  liquid: 'var(--chart-liquid)',
  other: 'var(--chart-other)',
  room: 'var(--chart-room)',
  cold: 'var(--chart-cold)',
  periwinkle: 'var(--chart-periwinkle)',
  slate: 'var(--chart-slate)',
} as const

export const CHART_AXIS_TICK = { fill: 'var(--text-subtle)', fontSize: 11.5 }

export const CHART_GRID_STROKE = 'var(--border)'

export const CHART_TOOLTIP_STYLE = {
  borderRadius: 12,
  border: '1px solid var(--border)',
  boxShadow: 'var(--shadow-pop)',
  fontSize: 13,
  color: 'var(--text)',
  background: 'var(--surface)',
}
