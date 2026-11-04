<script lang="ts" setup>
// Before and after on one track. Works in HTML with percentages, so it needs no JavaScript.
//   rows: { label, note, a, b, delta?, _group? }, series: [a, b] for names and formats
//   options: { min, max, lowerBetter }
import { cellText, chartColor, type ChartPanel } from '~/utils/chartSpec'

const props = defineProps<{ panel: ChartPanel }>()
const opt = computed(() => props.panel.options ?? {})
const rows = computed(() => props.panel.rows ?? [])
const aSeries = computed(() => props.panel.series![0]!)
const bSeries = computed(() => props.panel.series![1]!)
const colorA = computed(() => chartColor(aSeries.value.color ?? 'muted'))
const colorB = computed(() => chartColor(bSeries.value.color, 1))

const domain = computed(() => {
  const values = rows.value.flatMap(r => [r[aSeries.value.key], r[bSeries.value.key]]).map(Number)
  return { min: opt.value.min ?? Math.min(0, ...values), max: opt.value.max ?? Math.max(...values) }
})
// The middle of the track, so labels outside the dots always have room.
function pos(v: number) {
  const span = domain.value.max - domain.value.min || 1
  return 20 + ((v - domain.value.min) / span) * 60
}
const grouped = computed(() => {
  const out: { group: string, rows: any[] }[] = []
  for (const row of rows.value) {
    const group = row._group ?? ''
    const last = out[out.length - 1]
    if (last?.group === group) last.rows.push(row)
    else out.push({ group, rows: [row] })
  }
  return out
})
function view(row: any) {
  const a = pos(row[aSeries.value.key])
  const b = pos(row[bSeries.value.key])
  return {
    a,
    b,
    left: Math.min(a, b),
    width: Math.abs(a - b),
    aText: cellText(row, aSeries.value),
    bText: cellText(row, bSeries.value),
    aIsLeft: a <= b,
  }
}
</script>

<template>
  <div>
    <div class="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <span class="inline-flex items-center gap-1.5"><span class="dc-dot" :style="{ background: colorA }" />{{ aSeries.label }}</span>
      <span class="inline-flex items-center gap-1.5"><span class="dc-dot" :style="{ background: colorB }" />{{ bSeries.label }}</span>
    </div>
    <template v-for="block in grouped" :key="block.group">
      <div v-if="block.group" class="dc-eyebrow mb-1 mt-4">{{ block.group }}</div>
      <div v-for="row in block.rows" :key="row.label + (row.note ?? '')" class="dc-dumbbell-row">
        <div class="dc-dumbbell-label leading-tight">
          <div class="text-[13px] text-default">{{ row.label }}</div>
          <div v-if="row.note" class="text-[11px] text-muted">{{ row.note }}</div>
        </div>
        <div class="dc-dumbbell-track">
          <div class="dc-dumbbell-axis" />
          <div
            class="dc-dumbbell-bar"
            :style="{ left: `${view(row).left}%`, width: `${view(row).width}%`, background: `linear-gradient(90deg, ${view(row).aIsLeft ? colorA : colorB}, ${view(row).aIsLeft ? colorB : colorA})` }"
          />
          <span class="dc-dumbbell-dot" :style="{ left: `${view(row).a}%`, background: colorA }" />
          <span class="dc-dumbbell-dot dc-dumbbell-dot-b" :style="{ left: `${view(row).b}%`, background: colorB }" />
          <span
            class="dc-dumbbell-value text-muted"
            :style="view(row).aIsLeft ? { right: `calc(${100 - view(row).left}% + 10px)` } : { left: `calc(${view(row).left + view(row).width}% + 10px)` }"
          >{{ view(row).aText }}</span>
          <span
            class="dc-dumbbell-value font-medium text-highlighted"
            :style="view(row).aIsLeft ? { left: `calc(${view(row).left + view(row).width}% + 10px)` } : { right: `calc(${100 - view(row).left}% + 10px)` }"
          >{{ view(row).bText }}</span>
        </div>
        <div class="dc-number dc-dumbbell-delta text-xl leading-none">{{ row.delta }}</div>
      </div>
    </template>
  </div>
</template>
