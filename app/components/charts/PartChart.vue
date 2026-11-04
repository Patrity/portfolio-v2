<script lang="ts" setup>
// Part-to-whole charts.
import { VisBulletLegend, VisDonut, VisHeatmap, VisNestedDonut, VisRadialBar, VisRollingPinLegend, VisSingleContainer, VisTooltip, VisTreemap } from '@unovis/vue'
import { Donut, NestedDonut, RadialBar, Treemap } from '@unovis/ts'
import { chartColor, escapeHtml, formatValue, type ChartPanel } from '~/utils/chartSpec'

const props = defineProps<{ panel: ChartPanel, height: number }>()

const rows = computed(() => props.panel.rows ?? [])
const opt = computed(() => props.panel.options ?? {})
const series = computed(() => props.panel.series?.[0])
const xKey = computed(() => props.panel.x ?? 'label')
const value = (d: any) => d[series.value?.key ?? 'value']
const color = (d: any, i: number) => chartColor(d._color ?? (i % 8) + 1)
const legend = computed(() => rows.value.map((r, i) => ({ name: r[xKey.value], color: color(r, i) })))
// Sequential: one hue, mixed toward the surface so it holds up in both color modes.
const heatMax = computed(() => Math.max(...rows.value.map(r => Number(value(r)) || 0), 1))
const heatColor = (d: any) => {
  const share = Math.round(15 + ((Number(value(rowOf(d))) || 0) / heatMax.value) * 85)
  return `color-mix(in oklab, var(--chart-1) ${share}%, var(--chart-surface))`
}
const levels = computed(() => (opt.value.levels ?? []).map((key: string) => (d: any) => d[key]))
const rowOf = (d: any) => d?.data ?? d?.datum ?? d
const tip = (d: any) => {
  const row = rowOf(d)
  return `<strong>${escapeHtml(formatValue(value(row), series.value))}</strong> ${escapeHtml(row?.[xKey.value] ?? row?.key ?? '')}`
}
const triggers = computed(() => ({
  [Donut.selectors.segment]: tip,
  [RadialBar.selectors.segment]: tip,
  [NestedDonut.selectors.segment]: tip,
  [Treemap.selectors.tile]: tip,
}))
</script>

<template>
  <div>
    <VisSingleContainer :data="rows" :height="height - (panel.kind === 'treemap' || panel.kind === 'nestedDonut' ? 0 : 32)">
      <VisDonut
        v-if="panel.kind === 'donut'"
        :value="value"
        :color="color"
        :arc-width="opt.arcWidth ?? 36"
        :pad-angle="0.02"
        :corner-radius="4"
        :central-label="opt.centralLabel"
        :central-sub-label="opt.centralSubLabel"
      />
      <VisHeatmap
        v-else-if="panel.kind === 'heatmap'"
        :value="value"
        :num-rows="opt.numRows"
        :num-columns="opt.numColumns"
:color="heatColor"
        :cell-padding="2"
        :cell-corner-radius="4"
      />
      <VisRadialBar
        v-else-if="panel.kind === 'radialBar'"
        :value="value"
        :color="color"
        :central-label="opt.centralLabel"
      />
      <VisNestedDonut
        v-else-if="panel.kind === 'nestedDonut'"
        :layers="levels"
        :value="value"
      />
      <VisTreemap
        v-else
        :value="value"
        :layers="levels"
:tile-color="(d: any, i: number) => chartColor(rowOf(d)?._color ?? (i % 8) + 1)"
        :tile-padding="3"
        :tile-border-radius="6"
        :tile-label="(d: any) => `${d.data?.key ?? d.key ?? ''}`"
        :label-offset-x="10"
        :label-offset-y="12"
        :tile-label-small-font-size="12"
        :tile-label-medium-font-size="16"
        :tile-label-large-font-size="18"
      />
      <VisTooltip :triggers="triggers" />
    </VisSingleContainer>
    <VisRollingPinLegend
      v-if="panel.kind === 'heatmap'"
      :rects="[0, 25, 50, 75, 100].map(p => ({ color: `color-mix(in oklab, var(--chart-1) ${15 + p * 0.85}%, var(--chart-surface))` }))"
      :left-label-text="opt.lowLabel ?? 'Low'"
      :right-label-text="opt.highLabel ?? 'High'"
    />
    <VisBulletLegend v-else-if="panel.kind !== 'treemap' && panel.kind !== 'nestedDonut'" :items="legend" />
  </div>
</template>
