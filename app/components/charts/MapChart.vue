<script lang="ts" setup>
// Maps. Kept apart from the other renderers because the topology and Leaflet are heavy.
//   topojson: options { map: 'world' | 'us', points: [{ latitude, longitude, label, value }] }
//   leaflet / flowMap: same points, plus options.style (a MapLibre style URL or object)
import { VisLeafletFlowMap, VisLeafletMap, VisSingleContainer, VisTooltip, VisTopoJSONMap } from '@unovis/vue'
import { TopoJSONMap } from '@unovis/ts'
import { WorldMapTopoJSON, USATopoJSON } from '@unovis/ts/maps'
import { escapeHtml, type ChartPanel } from '~/utils/chartSpec'

const props = defineProps<{ panel: ChartPanel, height: number }>()

const opt = computed(() => props.panel.options ?? {})
const topojson = computed(() => (opt.value.map === 'us' ? USATopoJSON : WorldMapTopoJSON))
const points = computed(() => opt.value.points ?? [])
const flows = computed(() => opt.value.flows ?? [])
const data = computed(() => ({ points: points.value, areas: opt.value.areas ?? [], links: opt.value.links ?? [] }))
const triggers = { [TopoJSONMap.selectors.point]: (d: any) => escapeHtml(d?.label ?? d?.data?.label ?? '') }
const style = computed(() => opt.value.style)
</script>

<template>
  <VisSingleContainer v-if="panel.kind === 'topojson'" :data="data" :height="height">
    <VisTopoJSONMap
      :topojson="topojson"
      :map-fit-to-points="opt.fitToPoints ?? true"
      :map-feature-name="opt.map === 'us' ? 'states' : 'countries'"
      :disable-zoom="true"
      :point-color="() => 'var(--chart-1)'"
      :point-radius="opt.pointRadius ?? 6"
      :point-label="(d: any) => d.label"
      :point-latitude="(d: any) => d.latitude"
      :point-longitude="(d: any) => d.longitude"
    />
    <VisTooltip :triggers="triggers" />
  </VisSingleContainer>
  <div v-else :style="{ height: `${height}px` }">
    <VisLeafletFlowMap
      v-if="panel.kind === 'flowMap'"
      :style="style"
      :data="{ points, flows }"
      :height="height"
    />
    <VisLeafletMap
      v-else
      :style="style"
      :data="points"
      :point-latitude="(d: any) => d.latitude"
      :point-longitude="(d: any) => d.longitude"
      :point-label="(d: any) => d.label"
      :height="height"
    />
  </div>
</template>
