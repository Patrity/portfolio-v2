// Shared shape and formatting for ::data-chart specs in content/charts/**.json.
// Used by the prerendered table, the Unovis renderers, and the CSV/JSON download route.

export interface ChartSeries {
  key: string
  label: string
  /** Categorical slot (1-8), or 'muted' for the de-emphasis gray. */
  color?: number | 'muted'
  prefix?: string
  suffix?: string
  decimals?: number
}

export interface ChartReference {
  value: number
  label: string
}

export interface ChartPanel {
  title?: string
  kind: string
  x?: string
  rows?: Record<string, any>[]
  series?: ChartSeries[]
  height?: number
  max?: number
  min?: number
  orientation?: 'horizontal' | 'vertical'
  reference?: ChartReference[]
  xLabel?: string
  yLabel?: string
  /** Free-form per-kind options (nodes, links, map data, and so on). */
  options?: Record<string, any>
}

export interface ChartSpec extends ChartPanel {
  title: string
  subtitle?: string
  footnote?: string
  stats?: { value: string, label: string }[]
  panels?: ChartPanel[]
}

export function chartPanels(spec: ChartSpec): ChartPanel[] {
  return spec.panels?.length ? spec.panels : [spec]
}

export function formatValue(value: unknown, series?: ChartSeries): string {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value !== 'number') return String(value)
  const text = value.toLocaleString('en-US', {
    minimumFractionDigits: series?.decimals ?? 0,
    maximumFractionDigits: series?.decimals ?? 2,
  })
  return `${series?.prefix ?? ''}${text}${series?.suffix ?? ''}`
}

/** A row can override a displayed value, which is how estimates like "~700 to 1000" stay honest. */
export function cellText(row: Record<string, any>, series: ChartSeries): string {
  const override = row._labels?.[series.key]
  if (override) return override
  if (series.key === 'range' && row.low !== undefined) {
    return `${formatValue(row.low, series)} to ${formatValue(row.high, series)}`
  }
  return formatValue(row[series.key], series)
}

export function chartColor(slot: number | 'muted' | undefined, fallback = 1): string {
  return slot === 'muted' ? 'var(--chart-muted)' : `var(--chart-${slot ?? fallback})`
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c] as string
  ))
}

export interface FlatTable {
  headers: string[]
  rows: string[][]
}

/** One flat table per panel, for the accessible table view and the CSV download. */
export function panelTable(panel: ChartPanel): FlatTable {
  const x = panel.x ?? 'label'
  const series = panel.series ?? []
  const rows = panel.rows ?? []
  return {
    headers: [panel.xLabel ?? (x === 'label' ? '' : x), ...series.map(s => s.label)],
    rows: rows.map(row => [String(row[x] ?? ''), ...series.map(s => cellText(row, s))]),
  }
}

export function chartCsv(spec: ChartSpec): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const panels = chartPanels(spec)
  const lines: string[] = []
  for (const panel of panels) {
    const series = panel.series ?? []
    const x = panel.x ?? 'label'
    if (!series.length || !panel.rows?.length) continue
    const head = [
      ...(panels.length > 1 ? ['panel'] : []),
      x,
      ...series.flatMap(s => (s.key === 'range' ? ['low', 'high'] : [s.key])),
      'note',
    ]
    if (lines.length === 0 || panels.length === 1) lines.push(head.map(esc).join(','))
    else lines.push('', head.map(esc).join(','))
    for (const row of panel.rows) {
      const cells = [
        ...(panels.length > 1 ? [panel.title ?? ''] : []),
        String(row[x] ?? ''),
        ...series.flatMap(s => (s.key === 'range' ? [String(row.low ?? ''), String(row.high ?? '')] : [String(row[s.key] ?? '')])),
        String(row.note ?? ''),
      ]
      lines.push(cells.map(esc).join(','))
    }
  }
  return lines.join('\n') + '\n'
}

// Horizontal bar layout. Shared with DataChart so the reserved height is exact.
export function chartRowHeight(panel: ChartPanel): number {
  const seriesCount = panel.series?.length ?? 1
  const base = seriesCount > 1 ? 24 + seriesCount * 16 : 52
  // Long labels wrap to more lines on a phone. The row is sized from the text alone, so the height
  // is the same at every width and the box reserved before hydration stays exact.
  const longest = Math.max(0, ...(panel.rows ?? []).map(r => String(r.label ?? '').length + String(r.note ?? '').length))
  return longest > 44 ? Math.max(base, 84) : longest > 30 ? Math.max(base, 68) : base
}

/** Long legends wrap to two lines on a phone, so they get the room at every width. */
export function chartLegendHeight(panel: ChartPanel): number {
  const series = panel.series ?? []
  if (series.length < 2) return 0
  return series.reduce((sum, s) => sum + s.label.length, 0) > 36 ? 52 : 32
}

export function chartAxisHeight(panel: ChartPanel): number {
  return 32 + chartLegendHeight(panel)
}
