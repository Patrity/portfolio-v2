<script lang="ts" setup>
// Cartesian charts. Scales are pinned (explicit domains, explicit margins, no auto margin) so the
// HTML overlay, which holds category and value labels, lines up exactly with the marks.
import {
  VisArea, VisAxis, VisBulletLegend, VisBrush, VisCrosshair, VisFreeBrush, VisGroupedBar, VisLine,
  VisPlotband, VisPlotline, VisScatter, VisStackedBar, VisTimeline, VisTooltip, VisBoxplot,
  VisAnnotations, VisXYContainer, VisXYLabels,
} from '@unovis/vue'
import { GroupedBar, Scatter, StackedBar, Timeline } from '@unovis/ts'
import {
  cellText, chartColor, chartLegendHeight, escapeHtml, formatValue,
  type ChartPanel, type ChartSeries,
} from '~/utils/chartSpec'

const props = defineProps<{ panel: ChartPanel, height: number }>()

const wrap = ref<HTMLElement>()
const width = ref(0)
let resize: ResizeObserver | undefined
onMounted(() => {
  if (!wrap.value) return
  width.value = wrap.value.clientWidth
  resize = new ResizeObserver(([entry]) => { width.value = entry!.contentRect.width })
  resize.observe(wrap.value)
})
onBeforeUnmount(() => resize?.disconnect())

const opt = computed(() => props.panel.options ?? {})
const compact = computed(() => width.value > 0 && width.value < 560)
const rows = computed(() => props.panel.rows ?? [])
const series = computed<ChartSeries[]>(() => props.panel.series ?? [])
const kind = computed(() => props.panel.kind)
const xKey = computed(() => props.panel.x ?? 'label')

const isBarKind = computed(() => ['bar', 'groupedBar', 'range', 'stackedBar'].includes(kind.value))
const horizontal = computed(() => isBarKind.value && props.panel.orientation !== 'vertical')
const hasLegend = computed(() => series.value.length > 1)
const legendHeight = computed(() => chartLegendHeight(props.panel))
const legendItems = computed(() => series.value.map((s, i) => ({ name: s.label, color: colorOf(s, i) })))

function colorOf(s: ChartSeries | undefined, i: number): string {
  return chartColor(s?.color, i + 1)
}

// ---- value domain ----
const valueMax = computed(() => {
  // Optional columns come back from the content database as null.
  if (props.panel.max != null) return props.panel.max
  let max = 0
  for (const row of rows.value) {
    if (kind.value === 'stackedBar') {
      max = Math.max(max, series.value.reduce((sum, s) => sum + (row[s.key] ?? 0), 0))
      continue
    }
    if (kind.value === 'range') {
      max = Math.max(max, row.high ?? 0)
      continue
    }
    for (const s of series.value) max = Math.max(max, row[s.key] ?? 0)
  }
  for (const r of props.panel.reference ?? []) max = Math.max(max, r.value)
  return max * 1.05
})
const valueMin = computed(() => props.panel.min ?? 0)

// Round ticks at 1, 2, or 5 times a power of ten, so the axis never reads "162.54".
const valueTicks = computed(() => {
  const target = compact.value ? 3 : 5
  const span = valueMax.value - valueMin.value || 1
  const raw = span / target
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map(m => m * power).find(s => s >= raw) ?? raw
  const ticks: number[] = []
  for (let v = Math.ceil(valueMin.value / step) * step; v <= valueMax.value + step * 1e-6; v += step) {
    ticks.push(Number(v.toFixed(6)))
  }
  return ticks
})

// ---- layout ----
const seriesCount = computed(() => Math.max(series.value.length, 1))
const labelWidth = computed(() => (compact.value ? 124 : 216))
const valueGutter = computed(() => (compact.value ? 76 : 104))

const showLegend = computed(() => (kind.value === 'scatter' ? scatterLegend.value.length > 0 : !!(opt.value.legend ?? hasLegend.value)))
const margin = computed(() => {
  if (kind.value === 'timeline') {
    return { top: showLegend.value ? 34 : 4, bottom: 32, left: opt.value.rowLabelWidth ?? 130, right: 12 }
  }
  if (horizontal.value) {
    return { top: legendHeight.value, bottom: 32, left: labelWidth.value, right: valueGutter.value }
  }
  return {
    // Scatter legends list groups, so on a phone they take two lines.
    top: (showLegend.value ? (kind.value === 'scatter' && compact.value ? (scatterLegend.value.length > 4 ? 78 : 52) : Math.max(legendHeight.value, 32)) : 0) + (isBarKind.value ? 22 : 12) + (props.panel.yLabel ? 18 : 0),
    bottom: props.panel.xLabel ? 56 : 36,
    left: compact.value ? 44 : 56,
    right: compact.value ? 12 : 20,
  }
})
const innerWidth = computed(() => Math.max(width.value - margin.value.left - margin.value.right, 1))
const innerHeight = computed(() => Math.max(props.height - margin.value.top - margin.value.bottom, 1))

const categoryCount = computed(() => Math.max(rows.value.length, 1))
const categoryStep = computed(() => (horizontal.value ? innerHeight.value : innerWidth.value) / categoryCount.value)

// Bars are drawn at a fixed thickness so overlay labels can be placed from the same numbers.
const barThickness = computed(() => {
  if (horizontal.value) return seriesCount.value > 1 ? 14 : 24
  return Math.min(categoryStep.value * 0.7 / seriesCount.value, 44)
})
const groupWidth = computed(() => barThickness.value * (kind.value === 'groupedBar' ? seriesCount.value : 1) + (kind.value === 'groupedBar' ? (seriesCount.value - 1) * 2 : 0))
const barPadding = computed(() => (kind.value === 'groupedBar' && seriesCount.value > 1 ? 2 / (barThickness.value + 2) : 0))

function valuePx(v: number) {
  const span = valueMax.value - valueMin.value || 1
  return ((v - valueMin.value) / span) * (horizontal.value ? innerWidth.value : innerHeight.value)
}
function categoryCenter(i: number) {
  return (horizontal.value ? margin.value.top : margin.value.left) + categoryStep.value * (i + 0.5)
}
function seriesOffset(si: number) {
  if (kind.value !== 'groupedBar' || seriesCount.value < 2) return 0
  return (si - (seriesCount.value - 1) / 2) * (barThickness.value + 2)
}

// ---- overlay labels ----
const valueLabels = computed(() => {
  if (!isBarKind.value || width.value === 0) return []
  const out: { key: string, style: Record<string, string>, text: string }[] = []
  rows.value.forEach((row, i) => {
    const entries = kind.value === 'stackedBar' ? [] : series.value.map((s, si) => ({ s, si }))
    for (const { s, si } of entries) {
      const end = kind.value === 'range' ? row.high : row[s.key]
      if (end === undefined || end === null) continue
      const text = cellText(row, s)
      if (horizontal.value) {
        out.push({
          key: `${i}-${si}`,
          text,
          style: {
            left: `${margin.value.left + valuePx(end) + 6}px`,
            top: `${categoryCenter(i) + seriesOffset(si)}px`,
            transform: 'translateY(-50%)',
          },
        })
      }
      else {
        out.push({
          key: `${i}-${si}`,
          text,
          style: {
            left: `${categoryCenter(i) + seriesOffset(si)}px`,
            top: `${props.height - margin.value.bottom - valuePx(end) - 4}px`,
            transform: 'translate(-50%, -100%)',
          },
        })
      }
    }
  })
  return out
})

// Line charts label the last point of each series, which is enough with a legend and a crosshair.
const lineEndLabels = computed(() => {
  if (opt.value.endLabels === false || kind.value !== 'line' || width.value === 0 || !rows.value.length || !xDomain.value) return []
  const last = rows.value[rows.value.length - 1]!
  const [x0, x1] = xDomain.value
  return series.value.map((s, si) => ({
    key: `end-${si}`,
    text: cellText(last, s),
    style: {
      left: `${margin.value.left + ((numericX(last, rows.value.length - 1) - x0) / ((x1 - x0) || 1)) * innerWidth.value}px`,
      top: `${props.height - margin.value.bottom - valuePx(last[s.key]) - 6}px`,
      transform: 'translate(-100%, -100%)',
    },
  }))
})

// Callouts in data coordinates: [{ x, y, text, sub?, align? }]. Shared by scatter, line, and area.
function pointStyle(x: number, y: number, align: string) {
  const [x0, x1] = xDomain.value ?? [0, 1]
  return {
    left: `${margin.value.left + ((x - x0) / ((x1 - x0) || 1)) * innerWidth.value}px`,
    top: `${props.height - margin.value.bottom - valuePx(y)}px`,
    transform: align === 'left' ? 'translate(-100%, -120%)' : align === 'center' ? 'translate(-50%, -130%)' : 'translate(0, -120%)',
  }
}
// Unovis gives every record its own row, so a name is centered over its run of records.
// Its built-in row labels ignore the theme, so they're drawn here. Keep a name's records adjacent.
const timelineStep = computed(() => innerHeight.value / Math.max(rows.value.length, 1))
const timelineRows = computed(() => {
  if (kind.value !== 'timeline') return []
  const typeKey = opt.value.typeKey ?? 'type'
  const blocks: { name: string, first: number, count: number }[] = []
  rows.value.forEach((r, i) => {
    const last = blocks[blocks.length - 1]
    if (last?.name === r[typeKey]) last.count++
    else blocks.push({ name: r[typeKey], first: i, count: 1 })
  })
  return blocks.map(b => ({ name: b.name, top: margin.value.top + timelineStep.value * (b.first + b.count / 2) }))
})
// Short task names inside the bars on wider screens. Phones get them from the table.
const timelineBarLabels = computed(() => {
  if (kind.value !== 'timeline' || !opt.value.barLabelKey || compact.value || width.value === 0) return []
  const starts = rows.value.map(r => r[opt.value.startKey ?? 'start'])
  const ends = rows.value.map(r => r[opt.value.startKey ?? 'start'] + r[opt.value.lengthKey ?? 'length'])
  const x0 = Math.min(...starts)
  const x1 = Math.max(...ends)
  const labelW = margin.value.left
  const span = innerWidth.value
  return rows.value.map((r, i) => ({
    key: i,
    text: r[opt.value.barLabelKey],
    style: {
      left: `${labelW + ((r[opt.value.startKey ?? 'start'] - x0) / (x1 - x0)) * span}px`,
      top: `${margin.value.top + timelineStep.value * (i + 0.5)}px`,
      width: `${(r[opt.value.lengthKey ?? 'length'] / (x1 - x0)) * span}px`,
    },
  }))
})
const callouts = computed(() => {
  if (width.value === 0) return []
  return (opt.value.points ?? []).map((p: any, i: number) => ({ key: `p-${i}`, text: p.text, sub: p.sub, style: pointStyle(p.x, p.y, p.align ?? 'right') }))
})
// Estimates get their full range drawn, as a whisker behind the point: rows with yLow and yHigh.
const whiskers = computed(() => {
  if (kind.value !== 'scatter' || width.value === 0) return []
  const [x0, x1] = xDomain.value ?? [0, 1]
  return rows.value.filter(r => r.yLow != null).map((r, i) => ({
    key: i,
    style: {
      left: `${margin.value.left + ((numericX(r, i) - x0) / ((x1 - x0) || 1)) * innerWidth.value}px`,
      top: `${props.height - margin.value.bottom - valuePx(r.yHigh)}px`,
      height: `${valuePx(r.yHigh) - valuePx(r.yLow)}px`,
    },
  }))
})
const scatterLegend = computed(() => {
  const seen = new Map<string, string>()
  for (const r of rows.value) if (r._group) seen.set(r._group, chartColor(r._color, 1))
  return [...seen].map(([name, color]) => ({ name, color }))
})

const categoryLabels = computed(() => {
  if (!isBarKind.value || !horizontal.value || width.value === 0) return []
  return rows.value.map((row, i) => ({
    key: i,
    text: String(row[xKey.value] ?? ''),
    note: row.note as string | undefined,
    top: `${categoryCenter(i)}px`,
  }))
})

// ---- accessors ----
const barX = (_: any, i: number) => i
const yAccessors = computed(() => series.value.map(s => (d: any) => d[s.key] ?? 0))
const stackedAccessors = computed(() => {
  if (kind.value === 'range') return [(d: any) => d.low ?? 0, (d: any) => (d.high ?? 0) - (d.low ?? 0)]
  return yAccessors.value
})
const stackedColors = computed(() => {
  if (kind.value === 'range') {
    return (d: any, i: number) => (i === 0 ? 'transparent' : chartColor(d._color ?? series.value[0]?.color, 1))
  }
  return (_: any, i: number) => colorOf(series.value[i], i)
})
const barColor = (d: any, i: number) => {
  if (seriesCount.value === 1 && d?._color !== undefined) return chartColor(d._color)
  return colorOf(series.value[i], i)
}

const numericX = (d: any, i: number) => (typeof d[xKey.value] === 'number' ? d[xKey.value] : i)
const xDomain = computed<[number, number] | undefined>(() => {
  if (opt.value.xMin != null && opt.value.xMax != null) return [opt.value.xMin, opt.value.xMax]
  // Horizontal bars swap the scales: x carries values and y carries categories.
  if (horizontal.value) return [valueMin.value, valueMax.value]
  if (isBarKind.value) return [-0.5, categoryCount.value - 0.5]
  const xs = rows.value.map(numericX)
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : undefined
})

// Short series tick at their own x values, so a boxplot never reads "0.5".
const xTickValues = computed(() => {
  if (horizontal.value) return valueTicks.value
  if (isBarKind.value) return rows.value.map((_, i) => i)
  if (opt.value.xTickValues) return opt.value.xTickValues
  if (kind.value === 'scatter' || kind.value === 'timeline') return undefined
  return rows.value.length <= 12 ? rows.value.map(numericX) : undefined
})

const categoryTick = (v: number) => String(rows.value[Math.round(v)]?.[xKey.value] ?? '')
// A "+" belongs on a gain label, not on the axis, where it would read "+0%".
const valueTick = (v: number) => {
  const s = series.value[0]
  return formatValue(v, { ...s, decimals: undefined, prefix: s?.prefix === '+' ? '' : s?.prefix } as ChartSeries)
}

// ---- tooltips ----
function tooltipHtml(row: any): string {
  const lines = series.value.map((s, i) => {
    const swatch = `<span style="display:inline-block;width:12px;height:2px;margin-right:6px;vertical-align:middle;background:${seriesCount.value === 1 && row._color !== undefined ? chartColor(row._color) : colorOf(s, i)}"></span>`
    return `<div>${swatch}<strong>${escapeHtml(cellText(row, s))}</strong> <span style="opacity:.7">${escapeHtml(s.label)}</span></div>`
  })
  return `<div style="font-weight:500;margin-bottom:2px">${escapeHtml(row.label ?? row[xKey.value])}</div>${lines.join('')}`
}
const rowFrom = (d: any) => d?.datum ?? d
const tooltipTriggers = computed(() => ({
  [GroupedBar.selectors.bar]: (d: any) => tooltipHtml(rowFrom(d)),
  [StackedBar.selectors.bar]: (d: any) => tooltipHtml(rowFrom(d)),
  [Scatter.selectors.point]: (d: any) => tooltipHtml(rowFrom(d)),
  [Timeline.selectors.line]: (d: any) => escapeHtml(d?.[props.panel.options?.labelKey ?? 'label']),
}))
const crosshairTemplate = (row: any) => tooltipHtml(row)
const crosshairColor = (_: any, i: number) => colorOf(series.value[i], i)

// ---- options for the less common kinds ----
const brushSelection = computed(() => opt.value.brush as [number, number] | undefined)
const brushed = ref<[number, number] | undefined>()
const brushDomain = computed(() => brushed.value ?? xDomain.value)
function onBrushEnd(selection: [number, number]) {
  brushed.value = selection
}
const annotationItems = computed(() => (opt.value.annotations ?? []).map((a: any) => ({
  x: `${a.x}%`, y: `${a.y}%`, content: { text: a.text, fontSize: 12, color: 'var(--chart-ink-2)' },
})))
</script>

<template>
  <div ref="wrap" class="relative w-full" :style="{ height: `${height}px` }">
    <template v-if="width > 0">
      <div v-if="kind === 'scatter' ? scatterLegend.length : (opt.legend ?? hasLegend)" class="absolute left-0 right-0 top-0 z-10">
        <VisBulletLegend :items="kind === 'scatter' ? scatterLegend : (opt.legend ? opt.legend.map((l: any) => ({ name: l.name, color: chartColor(l.color) })) : legendItems)" />
      </div>

      <VisXYContainer
        :data="rows"
        :height="height"
        :margin="margin"
        :auto-margin="false"
        :x-domain="brushSelection ? brushDomain : (kind === 'timeline' ? (opt.xMin != null ? xDomain : undefined) : xDomain)"
        :y-domain="kind === 'timeline' ? undefined : (horizontal ? [-0.5, categoryCount - 0.5] : [valueMin, valueMax])"
        :y-direction="horizontal ? 'south' : 'north'"
      >
        <VisGroupedBar
          v-if="kind === 'bar' || kind === 'groupedBar'"
          :x="barX"
          :y="yAccessors"
          :color="barColor"
          :orientation="horizontal ? 'horizontal' : 'vertical'"
          :group-width="groupWidth"
          :group-max-width="groupWidth"
          :group-padding="0"
          :bar-padding="barPadding"
          :rounded-corners="4"
        />
        <VisStackedBar
          v-else-if="kind === 'stackedBar' || kind === 'range'"
          :x="barX"
          :y="stackedAccessors"
          :color="stackedColors"
          :orientation="horizontal ? 'horizontal' : 'vertical'"
          :bar-width="barThickness"
          :rounded-corners="4"
        />
        <template v-else-if="kind === 'line' || kind === 'area'">
          <VisArea
            v-if="kind === 'area'"
            :x="numericX"
            :y="yAccessors"
            :color="(_: any, i: number) => colorOf(series[i], i)"
            :opacity="0.85"
            curve-type="linear"
          />
          <VisLine
            v-else
            :x="numericX"
            :y="yAccessors"
            :color="(_: any, i: number) => colorOf(series[i], i)"
            :line-width="2"
            curve-type="linear"
          />
          <VisCrosshair :template="crosshairTemplate" :x="numericX" :y="yAccessors" :color="crosshairColor" />
        </template>
        <VisScatter
          v-else-if="kind === 'scatter'"
          :x="numericX"
          :y="yAccessors[0]"
          :size="(d: any) => d._size ?? opt.size ?? 10"
          :color="(d: any) => chartColor(d._color ?? series[0]?.color, 1)"
          :label="(d: any) => (compact && !d._phone ? '' : d[opt.pointLabelKey ?? xKey])"
          :label-position="(d: any) => d._pos ?? opt.labelPosition ?? 'right'"
          :label-hide-overlapping="false"
          :label-color="() => 'var(--chart-ink-2)'"
        />
        <VisBoxplot
          v-else-if="kind === 'boxplot'"
          :x="numericX"
          :median="(d: any) => d.median"
          :quartiles="(d: any) => [d.q1, d.q3]"
          :whiskers="(d: any) => [d.min, d.max]"
          :color="() => chartColor(series[0]?.color, 1)"
        />
        <VisTimeline
          v-else-if="kind === 'timeline'"
          :x="(d: any) => d[opt.startKey ?? 'start']"
          :line-duration="(d: any) => d[opt.lengthKey ?? 'length']"
          :line-row="(d: any) => d[opt.typeKey ?? 'type']"
          :color="(d: any) => chartColor(d._color, 1)"
          :show-row-labels="false"
          :alternating-row-colors="false"
:row-height="timelineStep"
          :line-width="timelineStep > 30 ? 8 : 7"
        />

        <VisPlotline
          v-for="r in panel.reference ?? []"
          :key="r.label"
          :axis="horizontal ? 'x' : 'y'"
          :value="r.value"
          :label-text="r.label"
          label-position="top-left"
          line-style="dash"
          color="var(--chart-ink-2)"
        />
        <VisPlotband
          v-for="(b, bi) in opt.bands ?? []"
          :key="bi"
          :axis="horizontal ? 'x' : 'y'"
          :from="b.from"
          :to="b.to"
          :label-text="b.label"
          color="color-mix(in oklab, var(--chart-muted) 16%, transparent)"
        />

        <VisAxis
          type="x"
          :grid-line="horizontal"
          :tick-line="false"
          :domain-line="!horizontal"
          :num-ticks="compact ? 3 : 5"
          :tick-format="opt.xTicks ? (v: number) => opt.xTicks[v] ?? '' : (opt.xSuffix || opt.xPrefix ? (v: number) => `${opt.xPrefix ?? ''}${v}${opt.xSuffix ?? ''}` : (isBarKind && !horizontal ? categoryTick : (horizontal ? valueTick : undefined)))"
          :tick-values="xTickValues"
          :label="panel.xLabel && !isBarKind ? panel.xLabel : undefined"
        />
        <VisAxis
          v-if="!horizontal && kind !== 'timeline'"
          type="y"
          :grid-line="true"
          :tick-line="false"
          :domain-line="false"
          :num-ticks="compact ? 3 : 5"
          :tick-format="valueTick"
          :tick-values="valueTicks"
        />
        <VisXYLabels
          v-if="opt.xyLabels"
          :x="numericX"
          :y="yAccessors[0]"
          :label="(d: any) => d[xKey]"
          background-color="transparent"
        />
        <VisBrush
          v-if="brushSelection"
          :selection="brushSelection"
          :on-brush-end="onBrushEnd"
          :draggable="true"
        />
        <VisFreeBrush v-if="opt.freeBrush" mode="x" />
        <VisAnnotations v-if="annotationItems.length" :items="annotationItems" />
        <VisTooltip :triggers="tooltipTriggers" />
      </VisXYContainer>

      <!-- Category and value labels. Text wears ink tokens, never the series color. -->
      <div class="pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          v-if="panel.yLabel && !horizontal && kind !== 'timeline'"
          class="absolute text-[11px] text-muted"
          :style="{ left: '0', top: `${margin.top - 22}px` }"
        >
          {{ panel.yLabel }}
        </div>
        <div
          v-for="r in timelineRows"
          :key="r.name"
          class="absolute left-0 -translate-y-1/2 text-[13px] leading-tight text-default"
          :style="{ top: `${r.top}px`, width: `${opt.rowLabelWidth ?? 130}px` }"
        >
          {{ r.name }}
        </div>
        <div
          v-for="b in timelineBarLabels"
          :key="b.key"
          class="absolute -translate-y-1/2 px-2 text-[11px] font-medium leading-tight text-white"
          :style="b.style"
        >
          {{ b.text }}
        </div>
        <div v-for="w in whiskers" :key="w.key" class="dc-whisker" :style="w.style" />
        <div v-for="p in callouts" :key="p.key" class="absolute whitespace-nowrap leading-tight" :style="p.style">
          <div class="dc-number text-xl leading-none">{{ p.text }}</div>
          <div v-if="p.sub" class="text-[11px] text-muted">{{ p.sub }}</div>
        </div>
        <div
          v-for="c in categoryLabels"
          :key="c.key"
          class="absolute left-0 -translate-y-1/2 pr-3 leading-tight"
          :style="{ top: c.top, width: `${labelWidth}px` }"
        >
          <div class="text-[13px] text-default">{{ c.text }}</div>
          <div v-if="c.note" class="text-[11px] text-muted">{{ c.note }}</div>
        </div>
        <div
          v-for="v in [...valueLabels, ...lineEndLabels]"
          :key="v.key"
          class="absolute whitespace-nowrap text-xs font-medium tabular-nums text-highlighted"
          :style="v.style"
        >
          {{ v.text }}
        </div>
      </div>
    </template>
  </div>
</template>
