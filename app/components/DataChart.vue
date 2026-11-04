<script lang="ts" setup>
// Data-driven chart for markdown posts, backed by content/charts/<post>/<name>.json:
//   ::data-chart{chart="gpu-unlock/rated-vs-measured"}
//   ::
//
// The title, the footnote, and every value (in a <details> table) are prerendered, so they are
// in the HTML for search engines and for readers without JavaScript. Unovis needs the DOM, so
// the plot itself mounts on the client, inside a box reserved at its final height.
//
// Text here deliberately avoids <p>, <li>, and headings: the narration follow-along highlights
// those elements, and chart text is not in the audio.
import type { Component } from 'vue'
import { chartAxisHeight, chartPanels, chartRowHeight, panelTable, type ChartPanel, type ChartSpec } from '~/utils/chartSpec'
import HiveChart from '~/components/charts/HiveChart.vue'
import MatrixChart from '~/components/charts/MatrixChart.vue'
import DumbbellChart from '~/components/charts/DumbbellChart.vue'
import SlopeChart from '~/components/charts/SlopeChart.vue'
import FramesChart from '~/components/charts/FramesChart.vue'

const props = defineProps<{ chart: string }>()

const XyChart = defineAsyncComponent(() => import('~/components/charts/XyChart.vue'))
const FlowChart = defineAsyncComponent(() => import('~/components/charts/FlowChart.vue'))
const PartChart = defineAsyncComponent(() => import('~/components/charts/PartChart.vue'))
const MapChart = defineAsyncComponent(() => import('~/components/charts/MapChart.vue'))

// These draw with plain HTML and SVG, so they render on the server, with no reserved box or lazy load.
const STATIC_RENDERERS: Record<string, Component> = {
  hive: HiveChart,
  matrix: MatrixChart,
  dumbbell: DumbbellChart,
  slope: SlopeChart,
  frames: FramesChart,
}

const { data } = await useAsyncData(`chart-${props.chart}`, () =>
  queryCollection('charts').where('stem', '=', `charts/${props.chart}`).first())

const spec = computed(() => data.value as unknown as ChartSpec | null)
const panels = computed(() => (spec.value ? chartPanels(spec.value) : []))
const downloadBase = computed(() => `/data/blog/${props.chart}`)

function rendererFor(kind: string) {
  if (['sankey', 'graph', 'chord'].includes(kind)) return FlowChart
  if (['donut', 'nestedDonut', 'treemap', 'radialBar', 'heatmap'].includes(kind)) return PartChart
  if (['topojson', 'leaflet', 'flowMap'].includes(kind)) return MapChart
  return XyChart
}

// The same arithmetic the renderers use, so the reserved box matches and nothing jumps on load.
function panelHeight(panel: ChartPanel): number {
  if (panel.height) return panel.height
  const rows = panel.rows?.length ?? 0
  if (['bar', 'groupedBar', 'range'].includes(panel.kind) && panel.orientation !== 'vertical') {
    return rows * chartRowHeight(panel) + chartAxisHeight(panel)
  }
  return 320
}

const root = ref<HTMLElement>()
const visible = ref(false)
let observer: IntersectionObserver | undefined

onMounted(() => {
  if (!root.value) return
  observer = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting)) {
      visible.value = true
      observer?.disconnect()
    }
  }, { rootMargin: '400px' })
  observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <figure v-if="spec" ref="root" class="data-chart not-prose my-8" :data-chart-id="chart">
    <figcaption class="mb-4">
      <div class="dc-title">{{ spec.title }}</div>
      <div v-if="spec.subtitle" class="mt-1 text-sm text-muted">{{ spec.subtitle }}</div>
    </figcaption>

    <div v-if="spec.stats?.length" class="dc-stats">
      <div v-for="stat in spec.stats" :key="stat.label" class="dc-stat">
        <div class="dc-number text-4xl leading-none">{{ stat.value }}</div>
        <div class="mt-1 text-xs leading-tight text-muted">{{ stat.label }}</div>
      </div>
    </div>

    <div
      v-for="(panel, i) in panels"
      :key="i"
      class="data-chart-panel"
      :class="i > 0 ? 'mt-6' : ''"
    >
      <div v-if="spec.panels?.length && panel.title" class="dc-eyebrow mb-2">
        {{ panel.title }}
      </div>
      <component :is="STATIC_RENDERERS[panel.kind]" v-if="STATIC_RENDERERS[panel.kind]" :panel="panel" />
      <div v-else class="relative" :style="{ minHeight: `${panelHeight(panel)}px` }">
        <component
          :is="rendererFor(panel.kind)"
          v-if="visible"
          :panel="panel"
          :height="panelHeight(panel)"
        />
        <div
          v-else
          class="absolute inset-0 animate-pulse rounded-lg bg-elevated/50"
          aria-hidden="true"
        />
      </div>
    </div>

    <div v-if="spec.footnote" class="mt-4 text-xs leading-relaxed text-muted">{{ spec.footnote }}</div>

    <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <details class="data-chart-table w-full">
        <summary class="inline-block cursor-pointer select-none hover:text-default">
          View the numbers
          <span class="mx-1" aria-hidden="true">·</span>
          <a :href="`${downloadBase}.csv`" download class="underline hover:text-default" @click.stop>CSV</a>
          <span class="mx-1" aria-hidden="true">·</span>
          <a :href="`${downloadBase}.json`" download class="underline hover:text-default" @click.stop>JSON</a>
        </summary>
        <div v-for="(panel, i) in panels" :key="i" class="mt-3 overflow-x-auto">
          <div v-if="spec.panels?.length && panel.title" class="mb-1 font-medium">{{ panel.title }}</div>
          <table v-if="panel.rows?.length && panel.series?.length" class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-default">
                <th
                  v-for="(head, h) in panelTable(panel).headers"
                  :key="h"
                  class="py-1 pr-4 font-medium"
                  scope="col"
                >
                  {{ head }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, r) in panelTable(panel).rows"
                :key="r"
                class="border-b border-default/50"
              >
                <td v-for="(cell, c) in row" :key="c" class="py-1 pr-4 tabular-nums">{{ cell }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </div>
  </figure>
</template>
